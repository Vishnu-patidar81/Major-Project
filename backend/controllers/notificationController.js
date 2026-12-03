/**
 * notificationController.js - In-App Notification Management
 * Fetch, mark-read, and clear notifications for the sidebar panel
 */

const Notification = require('../models/Notification');

/**
 * @desc    Get all notifications for current user (newest first)
 * @route   GET /api/notifications
 * @access  Private
 */
const getNotifications = async (req, res) => {
  try {
    const filter = { recipient: req.user._id };
    if (req.user.role === 'teacher') {
      if (req.query.mode === 'guide') filter.link = { $regex: '^/guide' };
      else if (req.query.mode === 'teacher') filter.link = { $regex: '^/teacher' };
    }

    const notifications = await Notification.find(filter)
      .populate('sender', 'name role')
      .sort({ createdAt: -1 })
      .limit(50); // Cap at 50 most recent

    const unreadCount = await Notification.countDocuments({
      ...filter,
      isRead: false,
    });

    res.status(200).json({ notifications, unreadCount });
  } catch (error) {
    console.error('Get Notifications Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Mark a specific notification as read
 * @route   PUT /api/notifications/:id/read
 * @access  Private
 */
const markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      recipient: req.user._id,
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    notification.isRead = true;
    await notification.save();

    res.status(200).json({ message: 'Marked as read' });
  } catch (error) {
    console.error('Mark As Read Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Mark ALL notifications as read for current user
 * @route   PUT /api/notifications/mark-all-read
 * @access  Private
 */
const markAllAsRead = async (req, res) => {
  try {
    const filter = { recipient: req.user._id, isRead: false };
    if (req.user.role === 'teacher') {
      if (req.query.mode === 'guide') filter.link = { $regex: '^/guide' };
      else if (req.query.mode === 'teacher') filter.link = { $regex: '^/teacher' };
    }

    await Notification.updateMany(
      filter,
      { $set: { isRead: true } }
    );

    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Mark All As Read Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Delete a notification
 * @route   DELETE /api/notifications/:id
 * @access  Private
 */
const deleteNotification = async (req, res) => {
  try {
    await Notification.findOneAndDelete({
      _id: req.params.id,
      recipient: req.user._id,
    });

    res.status(200).json({ message: 'Notification deleted' });
  } catch (error) {
    console.error('Delete Notification Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = { getNotifications, markAsRead, markAllAsRead, deleteNotification };
