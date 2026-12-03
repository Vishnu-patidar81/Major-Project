const ChatMessage = require('../models/ChatMessage');
const Group = require('../models/Group');

exports.getChatHistory = async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Role-based Access Checks
    if (req.user.role === 'student') {
      const isMember = group.members.some(m => m.toString() === req.user._id.toString());
      if (!isMember) {
        return res.status(403).json({ message: 'Access denied. You are not a member of this group.' });
      }
    } else if (req.user.role === 'guide') {
      if (group.guide?.toString() !== req.user._id.toString() || group.guideStatus !== 'accepted') {
        return res.status(403).json({ message: 'Access denied. You are not the accepted guide for this group.' });
      }
    } else if (req.user.role === 'teacher') {
      if (group.guide?.toString() !== req.user._id.toString() || group.guideStatus !== 'accepted') {
        return res.status(403).json({ message: 'Access denied. Teachers can only view chats for groups they guide.' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Unauthorized access role' });
    }

    const messages = await ChatMessage.find({ group: groupId })
      .populate('sender', 'name role')
      .sort({ createdAt: 1 })
      .limit(100); // lightweight limit

    res.status(200).json({ messages });
  } catch (error) {
    console.error('Get Chat History Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { groupId } = req.params;

    await ChatMessage.updateMany(
      { group: groupId, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    res.status(200).json({ message: 'Messages marked as read' });
  } catch (error) {
    console.error('Mark As Read Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getChatSummary = async (req, res) => {
  try {
    const { groupId } = req.params;
    const lastMessage = await ChatMessage.findOne({ group: groupId })
      .populate('sender', 'name role')
      .sort({ createdAt: -1 });

    const unreadCount = await ChatMessage.countDocuments({
      group: groupId,
      readBy: { $ne: req.user._id }
    });

    res.status(200).json({ lastMessage, unreadCount });
  } catch (error) {
    console.error('Get Chat Summary Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
