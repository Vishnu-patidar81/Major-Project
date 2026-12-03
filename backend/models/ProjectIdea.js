/**
 * ProjectIdea.js - Simplified Admin-managed Project Idea Bank
 * Contains ONLY Problem Statement and Description (including details and suggested tech stack).
 * Multiple groups may independently select and submit the same ProjectIdea.
 */
const mongoose = require('mongoose');

const projectIdeaSchema = new mongoose.Schema(
  {
    problemStatement: {
      type: String,
      required: [true, 'Problem Statement is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

projectIdeaSchema.index({ isActive: 1, createdAt: -1 });

const ProjectIdea = mongoose.model('ProjectIdea', projectIdeaSchema);
module.exports = ProjectIdea;
