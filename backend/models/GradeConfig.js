/**
 * GradeConfig.js - Versioned Grading Scale & Max Marks Configuration
 * Validates contiguous non-overlapping grade ranges covering 0% to 100%
 * and preserves historical versions so published results are never retroactively altered.
 */
const mongoose = require('mongoose');

const gradeRangeSchema = new mongoose.Schema(
  {
    grade: { type: String, required: true, trim: true },
    minPercentage: { type: Number, required: true, min: 0, max: 100 },
    maxPercentage: { type: Number, required: true, min: 0, max: 100 },
    description: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const gradeHistorySchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    maxMarks: { type: Number, required: true },
    ranges: [gradeRangeSchema],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedAt: { type: Date, default: Date.now },
    note: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const gradeConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true, trim: true },
    version: { type: Number, default: 1, min: 1 },
    maxMarks: { type: Number, required: true, default: 100, min: 1, max: 10000 },
    ranges: {
      type: [gradeRangeSchema],
      default: [
        { grade: 'A+', minPercentage: 90, maxPercentage: 100, description: 'Outstanding' },
        { grade: 'A', minPercentage: 80, maxPercentage: 89, description: 'Excellent' },
        { grade: 'B', minPercentage: 70, maxPercentage: 79, description: 'Very Good' },
        { grade: 'C', minPercentage: 50, maxPercentage: 69, description: 'Satisfactory' },
        { grade: 'F', minPercentage: 0, maxPercentage: 49, description: 'Needs Improvement' },
      ],
    },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    history: [gradeHistorySchema],
  },
  { timestamps: true }
);

/**
 * Validate grade ranges for bounds, duplicates, overlaps, and gaps.
 * Supports integer boundaries (e.g. 0-49, 50-69) and decimal boundaries (e.g. 0-49.99, 50-69.99).
 */
function validateGradeRanges(ranges, maxMarks) {
  const numMax = Number(maxMarks);
  if (!Number.isFinite(numMax) || numMax <= 0 || numMax > 10000) {
    return { valid: false, message: 'Default maxMarks must be between 1 and 10000' };
  }
  if (!Array.isArray(ranges) || ranges.length === 0) {
    return { valid: false, message: 'At least one grade range is required' };
  }

  const normalized = [];
  const seenGrades = new Set();

  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const grade = String(r?.grade || '').trim().toUpperCase();
    const minP = Number(r?.minPercentage);
    const maxP = Number(r?.maxPercentage);

    if (!grade) {
      return { valid: false, message: `Grade label is required at row ${i + 1}` };
    }
    if (seenGrades.has(grade)) {
      return { valid: false, message: `Duplicate grade label "${grade}"` };
    }
    seenGrades.add(grade);

    if (!Number.isFinite(minP) || !Number.isFinite(maxP)) {
      return { valid: false, message: `Grade "${grade}" must have numeric min and max percentages` };
    }
    if (minP < 0 || maxP > 100 || minP > maxP) {
      return {
        valid: false,
        message: `Invalid bounds for grade "${grade}": min (${minP}) must be >= 0, max (${maxP}) <= 100, and min <= max`,
      };
    }

    normalized.push({
      grade,
      minPercentage: minP,
      maxPercentage: maxP,
      description: String(r?.description || '').trim(),
    });
  }

  // Sort ascending by minPercentage
  normalized.sort((a, b) => a.minPercentage - b.minPercentage);

  if (normalized[0].minPercentage !== 0) {
    return {
      valid: false,
      message: `Lowest grade range ("${normalized[0].grade}") must start at 0% (found ${normalized[0].minPercentage}%)`,
    };
  }
  if (normalized[normalized.length - 1].maxPercentage !== 100) {
    return {
      valid: false,
      message: `Highest grade range ("${normalized[normalized.length - 1].grade}") must end at 100% (found ${normalized[normalized.length - 1].maxPercentage}%)`,
    };
  }

  for (let i = 1; i < normalized.length; i++) {
    const prev = normalized[i - 1];
    const curr = normalized[i];
    if (curr.minPercentage <= prev.maxPercentage) {
      return {
        valid: false,
        message: `Overlapping grade ranges between "${prev.grade}" (${prev.minPercentage}-${prev.maxPercentage}%) and "${curr.grade}" (${curr.minPercentage}-${curr.maxPercentage}%)`,
      };
    }
    if (curr.minPercentage - prev.maxPercentage > 1) {
      return {
        valid: false,
        message: `Gap detected between "${prev.grade}" (ends at ${prev.maxPercentage}%) and "${curr.grade}" (starts at ${curr.minPercentage}%)`,
      };
    }
  }

  // Return sorted descending (A+ first) for display
  const sortedDesc = [...normalized].sort((a, b) => b.minPercentage - a.minPercentage);
  return { valid: true, ranges: sortedDesc, maxMarks: numMax };
}

function resolveGradeForPercentage(percentage, ranges) {
  if (percentage === null || percentage === undefined || !Number.isFinite(Number(percentage))) {
    return null;
  }
  if (!Array.isArray(ranges) || ranges.length === 0) return null;

  const pct = Number(percentage);
  const sorted = [...ranges].sort((a, b) => b.minPercentage - a.minPercentage);

  for (const r of sorted) {
    if (pct >= r.minPercentage && pct <= r.maxPercentage) {
      return r.grade;
    }
  }
  // Handle decimal values falling in an integer boundary gap like 89.5 between 89 and 90
  for (let i = 0; i < sorted.length; i++) {
    if (pct >= sorted[i].minPercentage) {
      return sorted[i].grade;
    }
  }
  return sorted[sorted.length - 1].grade;
}

gradeConfigSchema.statics.validateGradeRanges = validateGradeRanges;
gradeConfigSchema.statics.resolveGradeForPercentage = resolveGradeForPercentage;

const GradeConfig = mongoose.model('GradeConfig', gradeConfigSchema);
module.exports = GradeConfig;
