const mongoose = require('mongoose');
const Notification = require('../models/Notification');

const getUserId = (user) => user?.userId || user?.id || user?._id;

const buildScopedFilter = (user) => {
  const normalizedRole = (user?.role || '').toUpperCase();
  const userId = getUserId(user);
  return {
    userId,
    $or: [{ role: '' }, { role: { $exists: false } }, ...(normalizedRole ? [{ role: normalizedRole }] : [])],
  };
};

// GET CURRENT USER'S NOTIFICATIONS + UNREAD COUNT
exports.getMyNotifications = async (req, res) => {
  try {
    const scope = buildScopedFilter(req.user);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find(scope)
        .sort({ createdAt: -1 })
        .limit(50),
      Notification.countDocuments({ ...scope, isRead: false }),
    ]);

    res.status(200).json({ notifications, unreadCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET UNREAD COUNT ONLY
exports.getUnreadCount = async (req, res) => {
  try {
    const scope = buildScopedFilter(req.user);
    const unreadCount = await Notification.countDocuments({
      ...scope,
      isRead: false,
    });
    res.status(200).json({ unreadCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MARK ONE NOTIFICATION AS READ
exports.markNotificationAsRead = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification ID.' });
    }

    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found.' });
    }

    const reqRole = (req.user.role || '').toUpperCase();
    const roleMatches = !notification.role || notification.role === reqRole;

    if (String(notification.userId) !== String(getUserId(req.user)) || !roleMatches) {
      return res.status(403).json({
        message: 'Not authorized to modify this notification.',
      });
    }

    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }

    const scope = buildScopedFilter(req.user);
    const unreadCount = await Notification.countDocuments({
      ...scope,
      isRead: false,
    });

    res.status(200).json({
      message: 'Notification marked as read.',
      notification,
      unreadCount,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MARK ALL NOTIFICATIONS FOR CURRENT USER AS READ
exports.markAllNotificationsAsRead = async (req, res) => {
  try {
    const scope = buildScopedFilter(req.user);
    await Notification.updateMany(
      { ...scope, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    res.status(200).json({
      message: 'All notifications marked as read.',
      unreadCount: 0,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
