const PresentationSchedule = require('../models/PresentationSchedule');
const AcademicYear = require('../models/AcademicYear');
const Group = require('../models/Group');
const User = require('../models/User');
const { createNotification } = require('../utils/notificationHelper');
const { isTeacherForGroup, isGuideForGroup, isMemberOfGroup } = require('../utils/accessControl');

const parseTimeToMinutes = (hhmm) => {
  if (typeof hhmm !== 'string') return null;
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

const formatMinutesToTime = (mins) => {
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
};

const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

const enumerateDates = (startDateStr, endDateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateStr || '') || !/^\d{4}-\d{2}-\d{2}$/.test(endDateStr || '')) {
    return { error: 'startDate and endDate must be in YYYY-MM-DD format' };
  }
  const start = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { error: 'Invalid startDate or endDate' };
  }
  if (start > end) {
    return { error: 'startDate must be on or before endDate' };
  }
  const dates = [];
  const cur = new Date(start);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    if (dates.length > 60) {
      return { error: 'Presentation date range cannot exceed 60 days' };
    }
  }
  return { dates };
};

const validateScheduleConfig = (config) => {
  if (!config || typeof config !== 'object') {
    return { valid: false, message: 'Schedule configuration is required' };
  }

  const dateRes = enumerateDates(config.startDate, config.endDate);
  if (dateRes.error) return { valid: false, message: dateRes.error };

  const startMin = parseTimeToMinutes(config.dailyStartTime);
  const endMin = parseTimeToMinutes(config.dailyEndTime);
  if (startMin === null || endMin === null || startMin >= endMin) {
    return { valid: false, message: 'Valid dailyStartTime < dailyEndTime (HH:mm) is required' };
  }

  const duration = Number(config.durationMinutes);
  const buffer = Number(config.bufferMinutes ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) {
    return { valid: false, message: 'durationMinutes must be a positive number' };
  }
  if (!Number.isFinite(buffer) || buffer < 0) {
    return { valid: false, message: 'bufferMinutes must be 0 or greater' };
  }

  const rooms = Array.isArray(config.rooms) ? config.rooms.map((r) => String(r).trim()).filter(Boolean) : [];
  if (rooms.length === 0) {
    return { valid: false, message: 'At least one room is required' };
  }
  if (new Set(rooms.map((r) => r.toLowerCase())).size !== rooms.length) {
    return { valid: false, message: 'Duplicate room names are not allowed' };
  }

  const panels = Array.isArray(config.panels) ? config.panels : [];
  if (panels.length === 0) {
    return { valid: false, message: 'At least one faculty panel is required' };
  }
  const panelNames = new Set();
  for (const p of panels) {
    const pname = String(p.name || '').trim();
    if (!pname) return { valid: false, message: 'Every panel must have a name' };
    if (panelNames.has(pname.toLowerCase())) {
      return { valid: false, message: `Duplicate panel name: ${pname}` };
    }
    panelNames.add(pname.toLowerCase());

    const fids = Array.isArray(p.facultyIds) ? p.facultyIds.map((id) => id.toString()) : [];
    if (fids.length === 0) {
      return { valid: false, message: `Panel "${pname}" must have at least one faculty member` };
    }
    if (new Set(fids).size !== fids.length) {
      return { valid: false, message: `Panel "${pname}" contains duplicate faculty members` };
    }
  }

  const breakWindows = Array.isArray(config.breakWindows) ? config.breakWindows : [];
  for (const bw of breakWindows) {
    const bStart = parseTimeToMinutes(bw.startTime);
    const bEnd = parseTimeToMinutes(bw.endTime);
    if (bStart === null || bEnd === null || bStart >= bEnd) {
      return { valid: false, message: `Invalid break window (${bw.startTime} - ${bw.endTime})` };
    }
  }

  return { valid: true, dates: dateRes.dates, startMin, endMin, duration, buffer, rooms, panels, breakWindows };
};

/**
 * Explicit faculty availability check — NEVER assumes availability when not configured.
 */
const isFacultyAvailable = (facultyId, date, slotStartMin, slotEndMin, facultyAvailability = []) => {
  const fidStr = facultyId.toString();
  const entry = (facultyAvailability || []).find((fa) => fa.facultyId && fa.facultyId.toString() === fidStr);
  if (!entry) {
    return { ok: false, reason: 'Faculty availability is not configured' };
  }
  if (!Array.isArray(entry.availableDates) || !entry.availableDates.includes(date)) {
    return { ok: false, reason: `Faculty is not available on ${date}` };
  }
  for (const bw of entry.blockedWindows || []) {
    if (bw.date === date) {
      const bStart = parseTimeToMinutes(bw.startTime);
      const bEnd = parseTimeToMinutes(bw.endTime);
      if (bStart !== null && bEnd !== null && overlaps(slotStartMin, slotEndMin, bStart, bEnd)) {
        return { ok: false, reason: `Faculty has a blocked window (${bw.startTime}-${bw.endTime}) on ${date}` };
      }
    }
  }
  return { ok: true };
};

const checkGroupEligibility = (group) => {
  if (group.projectStatus !== 'approved') {
    return { eligible: false, reason: `Project not approved (status: ${group.projectStatus || 'not_submitted'})` };
  }
  if (group.guideStatus !== 'accepted' || !group.guide) {
    return { eligible: false, reason: `Guide assignment not accepted (status: ${group.guideStatus || 'not_assigned'})` };
  }
  if ((!group.members || group.members.length === 0) && !group.leader) {
    return { eligible: false, reason: 'Group has no active members' };
  }
  return { eligible: true };
};

const runSchedulingEngine = (config, groups) => {
  const parsed = validateScheduleConfig(config);
  if (!parsed.valid) {
    throw new Error(parsed.message);
  }

  const { dates, startMin, endMin, duration, buffer, rooms, panels, breakWindows } = parsed;
  const breakRanges = breakWindows.map((bw) => ({
    start: parseTimeToMinutes(bw.startTime),
    end: parseTimeToMinutes(bw.endTime),
  }));

  // Build candidate time slots across all dates excluding break overlaps
  const candidateWindows = [];
  for (const date of dates) {
    let cursor = startMin;
    while (cursor + duration <= endMin) {
      const sEnd = cursor + duration;
      const hitsBreak = breakRanges.some((br) => overlaps(cursor, sEnd, br.start, br.end));
      if (!hitsBreak) {
        candidateWindows.push({
          date,
          startMin: cursor,
          endMin: sEnd,
          startTime: formatMinutesToTime(cursor),
          endTime: formatMinutesToTime(sEnd),
        });
      }
      cursor += duration + buffer;
    }
  }

  const slots = [];
  const unscheduledGroups = [];
  const scheduledGroupIds = new Set();

  // Occupancy trackers
  const roomBookings = [];    // { date, room, startMin, endMin }
  const facultyBookings = []; // { date, facultyId, startMin, endMin }

  const sortedGroups = [...groups].sort((a, b) => (a.groupName || '').localeCompare(b.groupName || ''));

  for (const grp of sortedGroups) {
    const elig = checkGroupEligibility(grp);
    if (!elig.eligible) {
      unscheduledGroups.push({ group: grp._id, groupName: grp.groupName, reason: elig.reason });
      continue;
    }

    if (scheduledGroupIds.has(grp._id.toString())) {
      continue;
    }

    let assigned = false;
    for (const win of candidateWindows) {
      if (assigned) break;

      for (const room of rooms) {
        const roomBusy = roomBookings.some(
          (rb) => rb.date === win.date && rb.room === room && overlaps(win.startMin, win.endMin, rb.startMin, rb.endMin)
        );
        if (roomBusy) continue;

        for (const panel of panels) {
          const panelFids = (panel.facultyIds || []).map((f) => f.toString());
          const allAvailable = panelFids.every(
            (fid) => isFacultyAvailable(fid, win.date, win.startMin, win.endMin, config.facultyAvailability).ok
          );
          if (!allAvailable) continue;

          const anyFacultyBusy = panelFids.some((fid) =>
            facultyBookings.some(
              (fb) => fb.date === win.date && fb.facultyId === fid && overlaps(win.startMin, win.endMin, fb.startMin, fb.endMin)
            )
          );
          if (anyFacultyBusy) continue;

          // Assign!
          slots.push({
            group: grp._id,
            panelName: panel.name,
            facultyIds: panel.facultyIds,
            room,
            date: win.date,
            startTime: win.startTime,
            endTime: win.endTime,
          });
          scheduledGroupIds.add(grp._id.toString());
          roomBookings.push({ date: win.date, room, startMin: win.startMin, endMin: win.endMin });
          for (const fid of panelFids) {
            facultyBookings.push({ date: win.date, facultyId: fid, startMin: win.startMin, endMin: win.endMin });
          }
          assigned = true;
          break;
        }
        if (assigned) break;
      }
    }

    if (!assigned) {
      const reason = candidateWindows.length === 0
        ? 'No valid time slots remain outside working hours and break windows'
        : 'No conflict-free room and panel slot satisfied configured faculty availability';
      unscheduledGroups.push({ group: grp._id, groupName: grp.groupName, reason });
    }
  }

  return { slots, unscheduledGroups };
};

/**
 * Full schedule revalidation (used after manual edits and before publishing)
 */
const validateFullSchedule = (config, slots) => {
  const conflicts = [];
  const parsed = validateScheduleConfig(config);
  if (!parsed.valid) {
    conflicts.push({ type: 'config_invalid', message: parsed.message, slotIndex: -1 });
    return conflicts;
  }

  const breakRanges = parsed.breakWindows.map((bw) => ({
    start: parseTimeToMinutes(bw.startTime),
    end: parseTimeToMinutes(bw.endTime),
    label: bw.label || 'Break',
  }));

  const seenGroups = new Map();

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const gid = s.group?._id ? s.group._id.toString() : s.group?.toString();
    if (!gid) {
      conflicts.push({ type: 'missing_group', message: `Slot #${i + 1} has no group`, slotIndex: i });
      continue;
    }
    if (seenGroups.has(gid)) {
      conflicts.push({ type: 'duplicate_group', message: `Group is scheduled more than once (slots #${seenGroups.get(gid) + 1} and #${i + 1})`, slotIndex: i });
    } else {
      seenGroups.set(gid, i);
    }

    if (!parsed.dates.includes(s.date)) {
      conflicts.push({ type: 'date_out_of_range', message: `Slot #${i + 1} date ${s.date} is outside [${config.startDate}..${config.endDate}]`, slotIndex: i });
    }

    const sStart = parseTimeToMinutes(s.startTime);
    const sEnd = parseTimeToMinutes(s.endTime);
    if (sStart === null || sEnd === null || sStart >= sEnd) {
      conflicts.push({ type: 'invalid_time', message: `Slot #${i + 1} has invalid start/end time`, slotIndex: i });
      continue;
    }

    if (sStart < parsed.startMin || sEnd > parsed.endMin) {
      conflicts.push({ type: 'outside_working_hours', message: `Slot #${i + 1} (${s.startTime}-${s.endTime}) is outside working hours (${config.dailyStartTime}-${config.dailyEndTime})`, slotIndex: i });
    }

    for (const br of breakRanges) {
      if (overlaps(sStart, sEnd, br.start, br.end)) {
        conflicts.push({ type: 'break_conflict', message: `Slot #${i + 1} overlaps break window (${br.label})`, slotIndex: i });
      }
    }

    if (!parsed.rooms.includes(s.room)) {
      conflicts.push({ type: 'invalid_room', message: `Slot #${i + 1} room "${s.room}" is not in configured rooms`, slotIndex: i });
    }

    const fids = (s.facultyIds || []).map((f) => (f?._id ? f._id.toString() : f.toString()));
    if (new Set(fids).size !== fids.length) {
      conflicts.push({ type: 'duplicate_faculty', message: `Slot #${i + 1} has duplicate faculty members`, slotIndex: i });
    }
    for (const fid of fids) {
      const avail = isFacultyAvailable(fid, s.date, sStart, sEnd, config.facultyAvailability);
      if (!avail.ok) {
        conflicts.push({ type: 'availability_conflict', message: `Slot #${i + 1}: ${avail.reason}`, slotIndex: i });
      }
    }

    for (let j = i + 1; j < slots.length; j++) {
      const o = slots[j];
      if (o.date !== s.date) continue;
      const oStart = parseTimeToMinutes(o.startTime);
      const oEnd = parseTimeToMinutes(o.endTime);
      if (oStart === null || oEnd === null || !overlaps(sStart, sEnd, oStart, oEnd)) continue;

      if (o.room === s.room) {
        conflicts.push({ type: 'room_conflict', message: `Room "${s.room}" double-booked on ${s.date} (slots #${i + 1} and #${j + 1})`, slotIndex: j });
      }

      const oFids = (o.facultyIds || []).map((f) => (f?._id ? f._id.toString() : f.toString()));
      const sharedFaculty = fids.filter((f) => oFids.includes(f));
      if (sharedFaculty.length > 0) {
        conflicts.push({ type: 'faculty_conflict', message: `Faculty conflict on ${s.date} between slots #${i + 1} and #${j + 1}`, slotIndex: j });
      }
    }
  }

  return conflicts;
};

const populateScheduleQuery = (query) =>
  query
    .populate('academicYearRef', 'name')
    .populate({
      path: 'slots.group',
      select: 'groupName projectDetails guide guideStatus members leader className section year academicClassRef academicYearRef',
      populate: [
        { path: 'guide', select: 'name email' },
        { path: 'members', select: 'name enrollmentNumber' },
      ],
    })
    .populate('slots.facultyIds', 'name email facultyId')
    .populate('unscheduledGroups.group', 'groupName projectStatus guideStatus')
    .populate('publishedBy', 'name email');

/**
 * @desc    Generate or regenerate a presentation schedule preview (Admin)
 * @route   POST /api/presentations/generate
 * @access  Private (Admin)
 */
const generateSchedule = async (req, res) => {
  try {
    const { scheduleId, academicYearId, title, config } = req.body;

    if (!academicYearId) {
      return res.status(400).json({ message: 'academicYearId is required' });
    }
    const ay = await AcademicYear.findById(academicYearId);
    if (!ay) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    const validation = validateScheduleConfig(config);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.message });
    }

    const groups = await Group.find({ academicYearRef: academicYearId })
      .populate('guide', 'name email')
      .populate('members', 'name enrollmentNumber');

    const { slots, unscheduledGroups } = runSchedulingEngine(config, groups);
    const conflicts = validateFullSchedule(config, slots);

    let schedule;
    if (scheduleId) {
      schedule = await PresentationSchedule.findById(scheduleId);
      if (!schedule) return res.status(404).json({ message: 'Schedule not found' });

      // Preserve prior published version in history before modifying
      if (schedule.status === 'published') {
        schedule.history.push({
          version: schedule.version,
          action: 'regenerated_from_published',
          actor: req.user._id,
          timestamp: new Date(),
          config: schedule.config,
          slots: schedule.slots,
          unscheduledGroups: schedule.unscheduledGroups,
        });
        schedule.version += 1;
        schedule.status = 'draft';
      }

      if (title) schedule.title = title;
      schedule.config = config;
      schedule.slots = slots;
      schedule.unscheduledGroups = unscheduledGroups;
      schedule.conflicts = conflicts;
      await schedule.save();
    } else {
      schedule = await PresentationSchedule.create({
        academicYearRef: academicYearId,
        title: title || `Presentation Schedule (${ay.name})`,
        status: 'draft',
        version: 1,
        config,
        slots,
        unscheduledGroups,
        conflicts,
        history: [
          {
            version: 1,
            action: 'generated_draft',
            actor: req.user._id,
            timestamp: new Date(),
            config,
            slots,
            unscheduledGroups,
          },
        ],
      });
    }

    const populated = await populateScheduleQuery(PresentationSchedule.findById(schedule._id));
    res.status(scheduleId ? 200 : 201).json({
      message: 'Presentation schedule preview generated',
      schedule: populated,
    });
  } catch (error) {
    console.error('Generate Schedule Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List presentation schedules for Admin
 * @route   GET /api/presentations
 * @access  Private (Admin)
 */
const getAdminSchedules = async (req, res) => {
  try {
    const filter = {};
    if (req.query.academicYearId) filter.academicYearRef = req.query.academicYearId;

    const schedules = await populateScheduleQuery(
      PresentationSchedule.find(filter).sort({ updatedAt: -1 })
    );
    res.status(200).json({ schedules, total: schedules.length });
  } catch (error) {
    console.error('Get Admin Schedules Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Manually adjust a slot and revalidate the complete schedule (Admin)
 * @route   PUT /api/presentations/:scheduleId/slots/:slotIndex
 * @access  Private (Admin)
 */
const updateScheduleSlot = async (req, res) => {
  try {
    const { scheduleId, slotIndex } = req.params;
    const idx = Number(slotIndex);
    const schedule = await PresentationSchedule.findById(scheduleId);
    if (!schedule) return res.status(404).json({ message: 'Schedule not found' });

    if (!Number.isInteger(idx) || idx < 0 || idx >= schedule.slots.length) {
      return res.status(400).json({ message: 'Invalid slotIndex' });
    }

    const { date, startTime, endTime, room, panelName, facultyIds, expectedVersion, expectedDocVersion } = req.body;

    if (expectedVersion !== undefined && Number(expectedVersion) !== schedule.version) {
      return res.status(409).json({
        message: `Stale schedule version (expected v${expectedVersion}, current v${schedule.version}). Please refresh and try again.`,
      });
    }
    if (expectedDocVersion !== undefined && Number(expectedDocVersion) !== schedule.__v) {
      return res.status(409).json({
        message: 'Concurrent schedule modification detected. Please refresh and try again.',
      });
    }

    const updatedSlots = schedule.slots.map((s) => s.toObject());
    const target = { ...updatedSlots[idx] };

    if (date !== undefined) target.date = date;
    if (startTime !== undefined) target.startTime = startTime;
    if (endTime !== undefined) target.endTime = endTime;
    if (room !== undefined) target.room = room;
    if (panelName !== undefined) {
      target.panelName = panelName;
      if (!facultyIds) {
        const matchedPanel = (schedule.config.panels || []).find((p) => p.name === panelName);
        if (matchedPanel) target.facultyIds = matchedPanel.facultyIds;
      }
    }
    if (facultyIds !== undefined) target.facultyIds = facultyIds;

    updatedSlots[idx] = target;

    const conflicts = validateFullSchedule(schedule.config, updatedSlots);
    if (conflicts.length > 0) {
      return res.status(409).json({
        message: conflicts[0].message,
        conflicts,
      });
    }

    const updatePayload = {
      $set: {
        slots: updatedSlots,
        conflicts: [],
      },
      $inc: { __v: 1 },
    };

    // Preserve published version in history if modifying a published schedule
    if (schedule.status === 'published') {
      updatePayload.$push = {
        history: {
          version: schedule.version,
          action: 'edited_from_published',
          actor: req.user._id,
          timestamp: new Date(),
          config: schedule.config,
          slots: schedule.slots,
          unscheduledGroups: schedule.unscheduledGroups,
        },
      };
      updatePayload.$set.version = schedule.version + 1;
      updatePayload.$set.status = 'draft';
    }

    const saved = await PresentationSchedule.findOneAndUpdate(
      { _id: scheduleId, __v: schedule.__v },
      updatePayload,
      { new: true }
    );

    if (!saved) {
      return res.status(409).json({
        message: 'Concurrent modification detected while saving slot. Please refresh and try again.',
      });
    }

    const populated = await populateScheduleQuery(PresentationSchedule.findById(saved._id));
    res.status(200).json({ message: 'Slot updated and full schedule validated', schedule: populated });
  } catch (error) {
    console.error('Update Schedule Slot Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Publish a conflict-free presentation schedule and send deduplicated notifications (Admin)
 * @route   POST /api/presentations/:scheduleId/publish
 * @access  Private (Admin)
 */
const publishSchedule = async (req, res) => {
  try {
    const { scheduleId } = req.params;
    const schedule = await PresentationSchedule.findById(scheduleId).populate({
      path: 'slots.group',
      select: 'groupName leader members guide academicClassRef className section',
    });

    if (!schedule) return res.status(404).json({ message: 'Schedule not found' });
    if (!schedule.slots || schedule.slots.length === 0) {
      return res.status(400).json({ message: 'Cannot publish an empty schedule with no assigned slots' });
    }

    const conflicts = validateFullSchedule(schedule.config, schedule.slots);
    if (conflicts.length > 0) {
      schedule.conflicts = conflicts;
      await schedule.save();
      return res.status(400).json({
        message: 'Cannot publish schedule with unresolved conflicts',
        conflicts,
      });
    }

    // If already published for this version, return idempotently with 0 duplicate notifications/history
    if (schedule.status === 'published') {
      const populatedExisting = await populateScheduleQuery(PresentationSchedule.findById(schedule._id));
      return res.status(200).json({
        message: 'Presentation schedule already published',
        alreadyPublished: true,
        notificationsSent: 0,
        schedule: populatedExisting,
      });
    }

    // Collect unique recipient IDs before atomic publish claim
    const teachers = await User.find({ role: 'teacher', isActive: true }).select(
      '_id assignedClasses academicClassRef className section'
    );
    const candidateRecipientMessages = new Map();

    for (const slot of schedule.slots) {
      const grp = slot.group;
      if (!grp) continue;

      const slotSummary = `${grp.groupName} on ${slot.date} (${slot.startTime}-${slot.endTime}) in ${slot.room} [Panel: ${slot.panelName}]`;

      const candidateIds = new Set();
      if (grp.leader) candidateIds.add(grp.leader.toString());
      for (const m of grp.members || []) candidateIds.add(m.toString());
      if (grp.guide) candidateIds.add(grp.guide.toString());
      for (const f of slot.facultyIds || []) candidateIds.add(f.toString());
      for (const t of teachers) {
        if (isTeacherForGroup({ ...t.toObject(), role: 'teacher' }, grp)) {
          candidateIds.add(t._id.toString());
        }
      }

      for (const rid of candidateIds) {
        if (!candidateRecipientMessages.has(rid)) {
          candidateRecipientMessages.set(rid, `[Presentation Scheduled] ${schedule.title} (v${schedule.version}): ${slotSummary}`);
        }
      }
    }

    const recipientIdsArray = Array.from(candidateRecipientMessages.keys());
    const historySnapshot = {
      version: schedule.version,
      action: 'published',
      actor: req.user._id,
      timestamp: new Date(),
      config: schedule.config,
      slots: schedule.slots.map((s) => ({
        ...s.toObject(),
        group: s.group?._id || s.group,
      })),
      unscheduledGroups: schedule.unscheduledGroups,
    };

    // Atomic transition draft -> published + notification claim for this version
    const claimed = await PresentationSchedule.findOneAndUpdate(
      {
        _id: scheduleId,
        __v: schedule.__v,
        status: 'draft',
        'notifiedVersions.version': { $ne: schedule.version },
      },
      {
        $set: {
          status: 'published',
          publishedAt: new Date(),
          publishedBy: req.user._id,
          conflicts: [],
        },
        $push: {
          history: historySnapshot,
          notifiedVersions: {
            version: schedule.version,
            recipientIds: recipientIdsArray,
            notifiedAt: new Date(),
          },
        },
        $inc: { __v: 1 },
      },
      { new: true }
    );

    if (!claimed) {
      // Another concurrent request won the publish race or modified the schedule
      const latest = await populateScheduleQuery(PresentationSchedule.findById(scheduleId));
      if (latest && latest.status === 'published' && latest.version === schedule.version) {
        return res.status(200).json({
          message: 'Presentation schedule already published',
          alreadyPublished: true,
          notificationsSent: 0,
          schedule: latest,
        });
      }
      return res.status(409).json({
        message: 'Concurrent modification detected during publish. Please refresh and try again.',
      });
    }

    for (const [recipientId, message] of candidateRecipientMessages.entries()) {
      await createNotification({
        recipient: recipientId,
        sender: req.user._id,
        title: 'Presentation Schedule Published',
        message,
        type: 'presentation_scheduled',
        link: '/presentations',
        relatedEntity: claimed._id,
        entityModel: 'PresentationSchedule',
      });
    }

    const populated = await populateScheduleQuery(PresentationSchedule.findById(claimed._id));
    res.status(200).json({
      message: 'Presentation schedule published',
      notificationsSent: recipientIdsArray.length,
      schedule: populated,
    });
  } catch (error) {
    console.error('Publish Schedule Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Role-scoped published presentation schedule retrieval
 * @route   GET /api/presentations/my-schedule
 * @access  Private (Student, Guide, Teacher, Admin)
 */
const getMyPresentationSchedule = async (req, res) => {
  try {
    const filter = { status: 'published' };
    if (req.query.academicYearId) {
      filter.academicYearRef = req.query.academicYearId;
    } else if (req.user.role === 'student' && req.user.academicYearRef) {
      filter.academicYearRef = req.user.academicYearRef;
    }

    const schedules = await populateScheduleQuery(
      PresentationSchedule.find(filter).sort({ publishedAt: -1 })
    );

    const uid = req.user._id.toString();
    const scoped = schedules
      .map((sch) => {
        const obj = sch.toObject();
        const filteredSlots = (obj.slots || []).filter((slot) => {
          const grp = slot.group;
          if (!grp) return false;
          if (req.user.role === 'admin') return true;
          if (req.user.role === 'student') return isMemberOfGroup(req.user, grp);
          const inPanel = (slot.facultyIds || []).some((f) => (f._id ? f._id.toString() : f.toString()) === uid);
          if (req.user.role === 'guide') return isGuideForGroup(req.user, grp) || inPanel;
          if (req.user.role === 'teacher') {
            return isTeacherForGroup(req.user, grp) || isGuideForGroup(req.user, grp) || inPanel;
          }
          return false;
        });

        return {
          _id: obj._id,
          title: obj.title,
          academicYearRef: obj.academicYearRef,
          version: obj.version,
          publishedAt: obj.publishedAt,
          status: obj.status,
          slots: filteredSlots,
        };
      })
      .filter((sch) => sch.slots.length > 0 || req.user.role === 'admin');

    res.status(200).json({ schedules: scoped });
  } catch (error) {
    console.error('Get My Presentation Schedule Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  generateSchedule,
  getAdminSchedules,
  updateScheduleSlot,
  publishSchedule,
  getMyPresentationSchedule,
  validateScheduleConfig,
  validateFullSchedule,
};
