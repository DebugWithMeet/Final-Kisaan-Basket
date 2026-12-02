const Notification = require('../models/Notification');
const User = require('../models/User');

/**
 * Create a MongoDB in-app notification safely with deduplication support.
 * Never throws so primary workflows are unaffected.
 */
const createNotification = async ({
  userId,
  role = '',
  type,
  title,
  message,
  relatedEntityType = '',
  relatedEntityId = null,
  dedupeKey = null,
  onlyIfNoUnread = false,
}) => {
  try {
    if (!userId || !type || !title || !message) return null;

    const normalizedRole = typeof role === 'string' ? role.toUpperCase() : '';

    if (dedupeKey) {
      const dedupeQuery = onlyIfNoUnread
        ? { userId, dedupeKey, isRead: false }
        : { userId, dedupeKey };

      const existing = await Notification.findOne(dedupeQuery);
      if (existing) {
        return existing;
      }
    }

    const notification = await Notification.create({
      userId,
      role: ['CUSTOMER', 'FARMER', 'ADMIN'].includes(normalizedRole)
        ? normalizedRole
        : '',
      type,
      title: String(title).trim(),
      message: String(message).trim(),
      relatedEntityType,
      relatedEntityId,
      dedupeKey,
      isRead: false,
    });

    return notification;
  } catch (err) {
    console.error('createNotification error:', err.message);
    return null;
  }
};

/**
 * Notify all ADMIN accounts safely using deduplication per admin user.
 */
const notifyAdmins = async ({
  type,
  title,
  message,
  relatedEntityType = '',
  relatedEntityId = null,
  dedupeKeyPrefix = null,
  onlyIfNoUnread = false,
}) => {
  try {
    const admins = await User.find({ role: 'ADMIN' }).select('_id');
    if (!admins.length) return [];

    const results = await Promise.all(
      admins.map((admin) =>
        createNotification({
          userId: admin._id,
          role: 'ADMIN',
          type,
          title,
          message,
          relatedEntityType,
          relatedEntityId,
          dedupeKey: dedupeKeyPrefix ? `${dedupeKeyPrefix}:${admin._id}` : null,
          onlyIfNoUnread,
        })
      )
    );
    return results.filter(Boolean);
  } catch (err) {
    console.error('notifyAdmins error:', err.message);
    return [];
  }
};

module.exports = { createNotification, notifyAdmins };
