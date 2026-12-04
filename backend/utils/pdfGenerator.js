/**
 * pdfGenerator.js - Programmatic PDF generation using PDFKit
 * Returns base64-encoded PDF strings stored in MongoDB and served to frontend
 */

const PDFDocument = require('pdfkit');

/**
 * Helper: convert a PDFDoc stream to base64 string
 * @param {PDFDocument} doc
 * @returns {Promise<string>} base64 encoded PDF
 */
const docToBase64 = (doc) => {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks).toString('base64')));
    doc.on('error', reject);
    doc.end();
  });
};

/**
 * generateMeetingPDF - Builds a meeting report PDF
 * @param {Object} meeting  - Meeting mongoose document
 * @param {Object} group    - Group mongoose document (populated)
 * @param {Object} guide    - Guide User document
 * @returns {Promise<string>} base64 PDF
 */
const generateMeetingPDF = async (meeting, group, guide) => {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });

  // ── Header ──────────────────────────────────────────────────────────────
  doc
    .fontSize(20)
    .font('Helvetica-Bold')
    .text('CollabX — Meeting Report', { align: 'center' });

  doc.moveDown(0.5);
  doc
    .fontSize(12)
    .font('Helvetica')
    .text('─'.repeat(72), { align: 'center' });

  doc.moveDown();

  // ── Group & Project Info ────────────────────────────────────────────────
  const labelW = 150;
  const addRow = (label, value) => {
    doc.font('Helvetica-Bold').text(label, { continued: true, width: labelW });
    doc.font('Helvetica').text(value || 'N/A');
  };

  addRow('Group Name:', group.groupName);
  addRow('Project Title:', group.projectDetails?.title);
  addRow('Domain:', group.projectDetails?.domain);
  addRow('Guide:', guide.name);
  addRow('Meeting No.:', `#${meeting.meetingNumber}`);
  addRow('Date:', new Date(meeting.scheduledDate).toDateString());
  addRow('Time:', meeting.scheduledTime);
  addRow('Mode:', meeting.mode);
  if (meeting.mode === 'Online' && meeting.meetingLink) {
    addRow('Link:', meeting.meetingLink);
  }
  addRow('Status:', meeting.status.toUpperCase());

  doc.moveDown();
  doc.font('Helvetica-Bold').fontSize(13).text('Agenda');
  doc.font('Helvetica').fontSize(11).text(meeting.agenda || 'N/A');

  doc.moveDown();

  // ── Report Section ───────────────────────────────────────────────────────
  if (meeting.meetingReport?.isReportFilled) {
    const r = meeting.meetingReport;

    doc.font('Helvetica-Bold').fontSize(13).text('Meeting Report');
    doc.moveDown(0.3);

    // Members present
    // Attendance Summary
    const totalMembersCount = group.members ? group.members.length : 0;
    const presentMembersCount = r.membersPresent ? r.membersPresent.length : 0;
    const absentMembersCount = Math.max(0, totalMembersCount - presentMembersCount);
    const attendancePercentage = totalMembersCount > 0 ? Math.round((presentMembersCount / totalMembersCount) * 100) : 0;

    doc.font('Helvetica-Bold').text('Attendance Summary');
    doc.font('Helvetica').text(`Total Members: ${totalMembersCount}`);
    doc.font('Helvetica').text(`Present Members: ${presentMembersCount}`);
    doc.font('Helvetica').text(`Absent Members: ${absentMembersCount}`);
    doc.font('Helvetica').text(`Attendance Percentage: ${attendancePercentage}%`);
    
    doc.moveDown(0.3);

    // Vector drawing helper for check/cross
    const drawCheck = (doc, x, y) => {
      doc.save()
         .strokeColor('#10B981')
         .lineWidth(1.5)
         .moveTo(x + 2, y + 4)
         .lineTo(x + 5, y + 7)
         .lineTo(x + 10, y + 1)
         .stroke()
         .restore();
    };

    const drawCross = (doc, x, y) => {
      doc.save()
         .strokeColor('#EF4444')
         .lineWidth(1.5)
         .moveTo(x + 2, y + 2)
         .lineTo(x + 10, y + 10)
         .moveTo(x + 10, y + 2)
         .lineTo(x + 2, y + 10)
         .stroke()
         .restore();
    };

    // Members present list
    doc.font('Helvetica-Bold').text('Members Present');
    let hasPresent = false;
    if (group.members) {
      group.members.forEach((m) => {
        if (r.membersPresent && r.membersPresent.includes(m.enrollmentNumber)) {
          const currentY = doc.y;
          drawCheck(doc, doc.x, currentY + 2);
          doc.font('Helvetica').text(`    ${m.name} (${m.enrollmentNumber})`);
          hasPresent = true;
        }
      });
    }
    if (!hasPresent) {
      doc.font('Helvetica').text('None');
    }

    doc.moveDown(0.3);

    // Members absent list
    doc.font('Helvetica-Bold').text('Members Absent');
    let hasAbsent = false;
    if (group.members) {
      group.members.forEach((m) => {
        if (!r.membersPresent || !r.membersPresent.includes(m.enrollmentNumber)) {
          const currentY = doc.y;
          drawCross(doc, doc.x, currentY + 2);
          doc.font('Helvetica').text(`    ${m.name} (${m.enrollmentNumber})`);
          hasAbsent = true;
        }
      });
    }
    if (!hasAbsent) {
      doc.font('Helvetica').text('None');
    }

    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').text('Discussion:');
    doc.font('Helvetica').text(r.discussion || 'N/A');

    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').text('Outcomes:');
    doc.font('Helvetica').text(r.outcomes || 'N/A');

    doc.moveDown(0.5);
    doc.font('Helvetica-Bold').text('Action Items:');
    doc.font('Helvetica').text(r.actionItems || 'N/A');

    if (r.nextMeetingDate) {
      doc.moveDown(0.5);
      addRow('Next Meeting:', new Date(r.nextMeetingDate).toDateString());
    }

    // ── Digital Signature Block ──────────────────────────────────────────
    doc.moveDown(1.5);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('─'.repeat(72));
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').text('Guide Verification Signature');
    doc.font('Helvetica').text(`Guide Name: ${guide.name}`);
    doc.font('Helvetica').text(`Faculty ID: ${guide.facultyId || 'N/A'}`);
    doc.font('Helvetica').text(`Verification Code: ${r.verificationCode || r.guideSignatureOtp || 'N/A'}`);
    doc
      .font('Helvetica')
      .text(
        `Submitted On: ${r.reportSubmittedAt ? new Date(r.reportSubmittedAt).toLocaleString() : 'N/A'}`
      );
    doc.font('Helvetica').text(`Status: Verified`);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('gray')
      .text(
        'This document is electronically signed. The verification code above serves as a verifiable digital consent marker.'
      );
  }

  // ── Footer ───────────────────────────────────────────────────────────────
  doc
    .moveDown(2)
    .fontSize(9)
    .fillColor('gray')
    .text(`Generated by CollabX on ${new Date().toLocaleString()}`, { align: 'center' });

  return docToBase64(doc);
};

const formatShortDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Draw a clean, page-break-safe table with dynamic row heights.
 */
const drawSimpleTable = (doc, { columns, rows, emptyMessage = 'No records found.' }) => {
  const startX = doc.page.margins.left;
  const pageBottom = doc.page.height - doc.page.margins.bottom;
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0);
  const padX = 6;
  const padY = 6;

  const drawHeader = () => {
    const headerH = 24;
    if (doc.y + headerH > pageBottom) {
      doc.addPage();
    }
    const y = doc.y;
    doc.save();
    doc.rect(startX, y, totalWidth, headerH).fill('#F3F4F6');
    doc.restore();
    doc.rect(startX, y, totalWidth, headerH).strokeColor('#D1D5DB').lineWidth(0.75).stroke();

    let x = startX;
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#111827');
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (i > 0) {
        doc.moveTo(x, y).lineTo(x, y + headerH).strokeColor('#D1D5DB').lineWidth(0.75).stroke();
      }
      doc.text(col.label, x + padX, y + 7, {
        width: col.width - padX * 2,
        align: col.align || 'left',
        lineBreak: false,
      });
      x += col.width;
    }
    doc.y = y + headerH;
  };

  if (!rows || rows.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor('#4B5563').text(emptyMessage);
    doc.fillColor('black');
    return;
  }

  drawHeader();

  for (const row of rows) {
    doc.font('Helvetica').fontSize(9.5);
    let maxTextH = 12;
    for (const col of columns) {
      const text = String(row[col.key] ?? '');
      const h = doc.heightOfString(text, {
        width: col.width - padX * 2,
        align: col.align || 'left',
      });
      if (h > maxTextH) maxTextH = h;
    }
    const rowH = Math.max(22, Math.ceil(maxTextH) + padY * 2);

    if (doc.y + rowH > pageBottom) {
      doc.addPage();
      drawHeader();
    }

    const y = doc.y;
    doc.rect(startX, y, totalWidth, rowH).strokeColor('#E5E7EB').lineWidth(0.75).stroke();

    let x = startX;
    doc.font('Helvetica').fontSize(9.5).fillColor('#111827');
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (i > 0) {
        doc.moveTo(x, y).lineTo(x, y + rowH).strokeColor('#E5E7EB').lineWidth(0.75).stroke();
      }
      doc.text(String(row[col.key] ?? ''), x + padX, y + padY, {
        width: col.width - padX * 2,
        align: col.align || 'left',
      });
      x += col.width;
    }
    doc.y = y + rowH;
  }
  doc.fillColor('black');
};

const MARKS_COLUMNS = [
  { key: 'studentName', label: 'Student Name', width: 125 },
  { key: 'groupName', label: 'Group Name', width: 85 },
  { key: 'projectTitle', label: 'Project Title', width: 235 },
  { key: 'marks', label: 'Marks', width: 70, align: 'right' },
];

const formatStudentWithEnrollment = (name, enrollmentNumber) => {
  const baseName = name || 'N/A';
  const enr = enrollmentNumber && enrollmentNumber !== 'N/A' ? String(enrollmentNumber).trim() : '';
  return enr ? `${baseName} (${enr})` : baseName;
};

const formatMarksRow = (r) => {
  const hasGroup = r.groupName && r.groupName !== 'No Group';
  const hasProject = r.projectTitle && r.projectTitle !== 'Not submitted';
  const marksText = r.evaluationStatus === 'Pending' || r.obtainedMarks == null || r.maxMarks == null
    ? 'Pending'
    : `${r.obtainedMarks}/${r.maxMarks}`;
  return {
    studentName: formatStudentWithEnrollment(r.studentName, r.enrollmentNumber),
    groupName: hasGroup ? r.groupName : '',
    projectTitle: hasProject ? r.projectTitle : '',
    marks: marksText,
  };
};

/**
 * generateEvaluationPDF - Builds a simplified Marks Report PDF for evaluations
 * @param {Array} evaluations - Array of populated Evaluation documents
 * @returns {Promise<string>} base64 PDF
 */
const generateEvaluationPDF = async (evaluations) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text('Marks Report', { align: 'center' });
  doc.moveDown(0.6);

  // Deduplicate one row per student (summing across evaluations if multiple)
  const byStudent = new Map();
  for (const ev of evaluations || []) {
    const gName = ev.group?.groupName || '';
    const pTitle = ev.group?.projectDetails?.title || '';
    for (const sm of ev.studentMarks || []) {
      const sid = (sm.student?._id || sm.student)?.toString() || sm.student?.name;
      if (!sid) continue;
      const existing = byStudent.get(sid) || {
        studentName: formatStudentWithEnrollment(sm.student?.name, sm.student?.enrollmentNumber),
        groupName: gName,
        projectTitle: pTitle,
        obtainedMarks: 0,
        maxMarks: 0,
      };
      existing.obtainedMarks += Number(sm.marks) || 0;
      existing.maxMarks += Number(ev.maxMarks) || 0;
      byStudent.set(sid, existing);
    }
  }

  const rows = Array.from(byStudent.values()).map((x) => ({
    studentName: x.studentName,
    groupName: x.groupName,
    projectTitle: x.projectTitle,
    marks: x.maxMarks > 0 ? `${x.obtainedMarks}/${x.maxMarks}` : 'Pending',
  }));

  drawSimpleTable(doc, { columns: MARKS_COLUMNS, rows, emptyMessage: 'No evaluations found.' });
  return docToBase64(doc);
};

/**
 * A. Student-wise Result PDF (simplified 4-column layout)
 */
const generateStudentResultPDF = async ({ student, group, evaluations, academicYearName }) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text('Marks Report', { align: 'center' });
  if (academicYearName) {
    doc.moveDown(0.2);
    doc.fontSize(10).font('Helvetica').fillColor('#4B5563').text(`Academic Year: ${academicYearName}`, { align: 'center' });
  }
  doc.fillColor('black').moveDown(0.6);

  let obtainedMarks = 0;
  let maxMarks = 0;
  let hasAnyMark = false;
  for (const ev of evaluations || []) {
    const sm = (ev.studentMarks || []).find(
      (x) => (x.student?._id || x.student)?.toString() === student._id.toString()
    );
    if (sm) {
      hasAnyMark = true;
      obtainedMarks += Number(sm.marks) || 0;
      maxMarks += Number(ev.maxMarks) || 0;
    }
  }

  const rows = [
    {
      studentName: formatStudentWithEnrollment(student.name, student.enrollmentNumber),
      groupName: group?.groupName || '',
      projectTitle: group?.projectDetails?.title || '',
      marks: hasAnyMark && maxMarks > 0 ? `${obtainedMarks}/${maxMarks}` : 'Pending',
    },
  ];

  drawSimpleTable(doc, { columns: MARKS_COLUMNS, rows });
  return docToBase64(doc);
};

/**
 * B. Group-wise Result PDF (simplified 4-column layout)
 */
const generateGroupResultPDF = async ({ group, evaluations, academicYearName }) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text(`Marks Report — ${group.groupName || 'Group'}`, { align: 'center' });
  if (academicYearName) {
    doc.moveDown(0.2);
    doc.fontSize(10).font('Helvetica').fillColor('#4B5563').text(`Academic Year: ${academicYearName}`, { align: 'center' });
  }
  doc.fillColor('black').moveDown(0.6);

  const rows = (group.members || []).map((member) => {
    let obtainedMarks = 0;
    let maxMarks = 0;
    let hasAnyMark = false;
    for (const ev of evaluations || []) {
      const sm = (ev.studentMarks || []).find(
        (x) => (x.student?._id || x.student)?.toString() === member._id.toString()
      );
      if (sm) {
        hasAnyMark = true;
        obtainedMarks += Number(sm.marks) || 0;
        maxMarks += Number(ev.maxMarks) || 0;
      }
    }
    return {
      studentName: formatStudentWithEnrollment(member.name, member.enrollmentNumber),
      groupName: group.groupName || '',
      projectTitle: group.projectDetails?.title || '',
      marks: hasAnyMark && maxMarks > 0 ? `${obtainedMarks}/${maxMarks}` : 'Pending',
    };
  });

  drawSimpleTable(doc, { columns: MARKS_COLUMNS, rows, emptyMessage: 'No members in this group.' });
  return docToBase64(doc);
};

/**
 * C. Class-wise Grade Sheet PDF (simplified 4-column layout)
 */
const generateClassGradeSheetPDF = async ({ classLabel, rows, academicYearName }) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text('Marks Report', { align: 'center' });
  const subParts = [
    academicYearName ? `Academic Year: ${academicYearName}` : '',
    classLabel ? `Class: ${classLabel}` : '',
  ].filter(Boolean);
  if (subParts.length > 0) {
    doc.moveDown(0.2);
    doc.fontSize(10).font('Helvetica').fillColor('#4B5563').text(subParts.join('   |   '), { align: 'center' });
  }
  doc.fillColor('black').moveDown(0.6);

  const tableRows = (rows || []).map(formatMarksRow);
  drawSimpleTable(doc, { columns: MARKS_COLUMNS, rows: tableRows, emptyMessage: 'No students found for this class.' });

  return docToBase64(doc);
};

/**
 * D. Complete Academic Year PDF (simplified 4-column layout)
 */
const generateAcademicYearReportPDF = async ({ academicYearName, sections }) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text('Marks Report', { align: 'center' });
  if (academicYearName) {
    doc.moveDown(0.2);
    doc.fontSize(10).font('Helvetica').fillColor('#4B5563').text(`Academic Year: ${academicYearName}`, { align: 'center' });
  }
  doc.fillColor('black').moveDown(0.6);

  if (!sections || sections.length === 0) {
    doc.font('Helvetica').fontSize(10).text('No student records found for this academic year.');
  } else {
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      if (i > 0) doc.moveDown(0.8);
      if (doc.y > doc.page.height - doc.page.margins.bottom - 60) {
        doc.addPage();
      }
      doc.font('Helvetica-Bold').fontSize(11).fillColor('black').text(sec.label || 'Class');
      doc.moveDown(0.3);
      const tableRows = (sec.rows || []).map(formatMarksRow);
      drawSimpleTable(doc, { columns: MARKS_COLUMNS, rows: tableRows });
    }
  }

  return docToBase64(doc);
};

/**
 * E. Consolidated Group Meeting Report PDF
 * Simplified layout: Group Name heading + table of ONLY Date and Topic Discussed.
 */
const generateConsolidatedMeetingPDF = async ({ group, meetings }) => {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.fontSize(16).font('Helvetica-Bold').fillColor('black').text(
    `Meeting Report – ${group?.groupName || 'Group'}`,
    { align: 'center' }
  );
  doc.moveDown(0.8);

  const columns = [
    { key: 'date', label: 'Meeting Date', width: 120 },
    { key: 'topic', label: 'Topic Discussed', width: 395 },
  ];

  const rows = (meetings || []).map((m) => ({
    date: formatShortDate(m.completedDate || m.scheduledDate || m.createdAt),
    topic: m.topic || m.agenda || '—',
  }));

  drawSimpleTable(doc, {
    columns,
    rows,
    emptyMessage: 'No meetings recorded for this group yet.',
  });

  return docToBase64(doc);
};

/**
 * generateGuideAllocationPDF - Consolidated Guide Allocation PDF organized by Class / Section
 * for a single Academic Session and Study Year.
 */
const generateGuideAllocationPDF = async ({
  academicSessionName,
  studyYear,
  version = 1,
  generatedAt = new Date(),
  sections = [],
}) => {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });

  doc.fontSize(17).font('Helvetica-Bold').text('CollabX — Consolidated Guide Allocation Report', { align: 'center' });
  doc.moveDown(0.3);
  doc
    .fontSize(10.5)
    .font('Helvetica')
    .text(
      `Academic Session: ${academicSessionName || 'N/A'}   |   Study Year: Year ${studyYear}   |   Version: v${version}`,
      { align: 'center' }
    );
  doc
    .fontSize(9)
    .fillColor('#6B7280')
    .text(`Generated: ${new Date(generatedAt).toLocaleString()}`, { align: 'center' });
  doc.fillColor('black');
  doc.moveDown(0.5);
  doc.fontSize(10).text('─'.repeat(80), { align: 'center' });

  if (sections.length === 0) {
    doc.moveDown();
    doc.font('Helvetica').fontSize(11).text('No allocated groups found for this Academic Session and Study Year.', { align: 'center' });
    return docToBase64(doc);
  }

  for (const section of sections) {
    if (doc.y > 670) doc.addPage();
    doc.moveDown(0.7);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#1E3A8A')
      .text(section.label);
    doc.fillColor('black');
    doc.fontSize(9).text('─'.repeat(80));
    doc.moveDown(0.3);

    for (let i = 0; i < section.groups.length; i++) {
      const g = section.groups[i];
      if (doc.y > 670) doc.addPage();

      doc.font('Helvetica-Bold').fontSize(10).text(`${i + 1}. Group: ${g.groupName}`);
      doc.font('Helvetica').fontSize(9.5);
      doc.text(`   Department / Class / Section: ${section.label}`);
      doc.text(`   Selected Problem Statement: ${g.problemStatement || 'N/A'}`);
      doc.text(`   Assigned Guide: ${g.guideName || 'N/A'} (Faculty ID: ${g.guideFacultyId || 'N/A'})`);
      const membersText = (g.members || [])
        .map((m) => `${m.name} (${m.enrollmentNumber || 'N/A'})${m.isLeader ? ' [Leader]' : ''}`)
        .join(', ');
      doc.text(`   Group Members: ${membersText || 'N/A'}`);
      doc.moveDown(0.45);
    }
  }

  return docToBase64(doc);
};

module.exports = {
  generateMeetingPDF,
  generateEvaluationPDF,
  generateStudentResultPDF,
  generateGroupResultPDF,
  generateClassGradeSheetPDF,
  generateAcademicYearReportPDF,
  generateConsolidatedMeetingPDF,
  generateGuideAllocationPDF,
};
