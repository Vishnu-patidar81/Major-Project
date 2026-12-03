/**
 * notificationHelper.js - Utility to create notifications
 * Centralised so all controllers use the same pattern
 */
const Notification = require('../models/Notification');

/**
 * createNotification - saves a notification document
 * @param {Object} opts
 * @param {ObjectId} opts.recipient
 * @param {ObjectId} [opts.sender]
 * @param {string}   [opts.title]
 * @param {string}   [opts.reason]
 * @param {string}   opts.message
 * @param {string}   [opts.type]
 * @param {string}   [opts.link]
 * @param {ObjectId} [opts.relatedEntity]
 * @param {string}   [opts.entityModel]
 */
const createNotification = async (opts) => {
  try {
    const notification = await Notification.create({
      recipient: opts.recipient,
      sender: opts.sender || null,
      title: opts.title || undefined,
      message: opts.message,
      reason: opts.reason || undefined,
      type: opts.type || 'general',
      link: opts.link || '',
      relatedEntity: opts.relatedEntity || undefined,
      entityModel: opts.entityModel || undefined,
    });

    if (global.ioEmit) {
      global.ioEmit(opts.recipient.toString(), 'notification:new', notification);
    }
  } catch (err) {
    // Log but don't crash the parent request
    console.error('createNotification error:', err.message);
  }
};

module.exports = { createNotification };
