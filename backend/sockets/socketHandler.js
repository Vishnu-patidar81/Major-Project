const jwt = require('jsonwebtoken');
const ChatMessage = require('../models/ChatMessage');
const User = require('../models/User');
const Group = require('../models/Group');

const onlineUsers = new Map();

module.exports = (io) => {
  // Middleware to authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }
      
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`🔌 Client connected: ${socket.id} (User: ${user.name})`);

    // Automatically join the user's personal room for direct notifications
    socket.join(user._id.toString());
    console.log(`👤 Client joined user room: ${user._id}`);

    if (!onlineUsers.has(user._id.toString())) {
      onlineUsers.set(user._id.toString(), new Set());
    }
    onlineUsers.get(user._id.toString()).add(socket.id);
    io.emit('presence:online_list', Array.from(onlineUsers.keys()));

    // Verify room authorization before joining
    socket.on('chat:join', async ({ groupId }) => {
      try {
        const group = await Group.findById(groupId);
        if (!group) return;

        // Check authorization: Admin/Teacher, or Group Leader/Member, or Assigned Guide
        const isAdminOrTeacher = ['admin', 'teacher'].includes(user.role);
        const isMember = group.members.some(id => id.toString() === user._id.toString());
        const isLeader = group.leader.toString() === user._id.toString();
        const isGuide = group.guide && group.guide.toString() === user._id.toString();

        if (isAdminOrTeacher || isMember || isLeader || isGuide) {
          socket.join(groupId);
          console.log(`💬 Client ${user.name} joined chat room: ${groupId}`);
        } else {
          console.log(`🚫 Unauthorized chat join attempt by ${user.name} for group ${groupId}`);
        }
      } catch (err) {
        console.error('Socket chat join error:', err.message);
      }
    });

    socket.on('chat:leave', ({ groupId }) => {
      socket.leave(groupId);
      console.log(`💬 Client ${user.name} left chat room: ${groupId}`);
    });

    socket.on('chat:message', async ({ groupId, message }) => {
      try {
        // Prevent spoofing by deriving sender ID and role from the authenticated socket
        const senderId = user._id;
        const senderRole = user.role;

        // Optionally, verify they are in the room before allowing message
        if (!socket.rooms.has(groupId)) {
          console.log(`🚫 ${user.name} tried to send message to ${groupId} without joining`);
          return;
        }

        const msg = await ChatMessage.create({
          group: groupId,
          sender: senderId,
          senderRole: senderRole,
          message: message,
          readBy: [senderId]
        });

        const populated = await ChatMessage.findById(msg._id).populate('sender', 'name role');
        io.to(groupId).emit('chat:message', populated);

        // Conditional Notification Logic: Send database notification only if receiver is offline or not viewing chat.
        const group = await Group.findById(groupId);
        if (group) {
          const recipients = [];
          group.members.forEach(memberId => {
            if (memberId.toString() !== senderId.toString()) {
              recipients.push(memberId.toString());
            }
          });
          if (group.guide && group.guideStatus === 'accepted' && group.guide.toString() !== senderId.toString()) {
            recipients.push(group.guide.toString());
          }

          const socketsInRoom = io.sockets.adapter.rooms.get(groupId);
          const { createNotification } = require('../utils/notificationHelper');
          const formattedDate = new Date().toLocaleString();

          for (const recipientId of recipients) {
            let isViewingChat = false;
            if (onlineUsers.has(recipientId)) {
              const userSockets = onlineUsers.get(recipientId);
              if (socketsInRoom && userSockets) {
                for (const socketId of userSockets) {
                  if (socketsInRoom.has(socketId)) {
                    isViewingChat = true;
                    break;
                  }
                }
              }
            }

            if (!isViewingChat) {
              await createNotification({
                recipient: recipientId,
                sender: senderId,
                title: 'New Chat Message',
                message: `[New Chat Message] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${user.name}" | Date: ${formattedDate}`,
                type: 'general',
                link: ['guide', 'teacher'].includes(user.role) ? '/guide/dashboard' : '/student/dashboard',
                relatedEntity: group._id,
                entityModel: 'Group',
              });
            }
          }
        }
      } catch (err) {
        console.error('Socket chat message write error:', err.message);
      }
    });

    socket.on('chat:typing', ({ groupId }) => {
      if (socket.rooms.has(groupId)) {
        socket.to(groupId).emit('chat:typing', { userName: user.name });
      }
    });

    socket.on('chat:stopTyping', ({ groupId }) => {
      if (socket.rooms.has(groupId)) {
        socket.to(groupId).emit('chat:stopTyping');
      }
    });

    socket.on('disconnect', () => {
      let disconnectedUserId = user._id.toString();
      if (onlineUsers.has(disconnectedUserId)) {
        const sockets = onlineUsers.get(disconnectedUserId);
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(disconnectedUserId);
          io.emit('presence:online_list', Array.from(onlineUsers.keys()));
        }
      }
      console.log(`🔌 Client disconnected: ${socket.id} (User: ${user.name})`);
    });
  });

  // Global socket emitter helper
  global.ioEmit = (room, event, data) => {
    console.log(`📡 Emitting event "${event}" to room "${room}"`);
    io.to(room).emit(event, data);
  };
};
