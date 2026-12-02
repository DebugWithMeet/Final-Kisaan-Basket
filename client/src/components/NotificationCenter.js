import React, { useEffect, useState } from 'react';

const parseSafeJson = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

function NotificationCenter({ mode = 'dropdown', onUnreadChange }) {
  const token = localStorage.getItem('token');
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    fetchNotifications();
    // eslint-disable-next-line
  }, [token]);

  const updateUnread = (count) => {
    setUnreadCount(count);
    if (typeof onUnreadChange === 'function') {
      onUnreadChange(count);
    }
  };

  const fetchNotifications = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('http://localhost:5000/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseSafeJson(res);
      if (!res.ok || !data) {
        setError(data?.message || 'Unable to load notifications.');
        return;
      }
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      updateUnread(Number(data.unreadCount) || 0);
    } catch {
      setError('Network error while loading notifications.');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkRead = async (id) => {
    setError('');
    try {
      const res = await fetch(`http://localhost:5000/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseSafeJson(res);
      if (!res.ok || !data) {
        setError(data?.message || 'Could not mark notification as read.');
        return;
      }
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? data.notification : n))
      );
      updateUnread(Number(data.unreadCount) || 0);
    } catch {
      setError('Network error while updating notification.');
    }
  };

  const handleMarkAllRead = async () => {
    setError('');
    try {
      const res = await fetch('http://localhost:5000/api/notifications/read-all', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        setError(data?.message || 'Could not mark all notifications as read.');
        return;
      }
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
      );
      updateUnread(0);
    } catch {
      setError('Network error while updating notifications.');
    }
  };

  const renderFeed = () => (
    <div className="kb-notif-list">
      <div className="kb-notif-header">
        <strong>Notifications ({unreadCount} unread)</strong>
        {unreadCount > 0 && (
          <button
            type="button"
            className="kb-btn-link"
            onClick={handleMarkAllRead}
          >
            Mark all as read
          </button>
        )}
      </div>

      {error && (
        <p
          style={{
            color: '#c62828',
            fontSize: '0.86rem',
            margin: '0.35rem 0',
          }}
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="kb-muted-note">Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p className="kb-muted-note">No notifications yet.</p>
      ) : (
        notifications.map((n) => (
          <div
            key={n._id}
            className={`kb-notif-item ${n.isRead ? 'read' : 'unread'}`}
          >
            <div className="kb-notif-item-top">
              <span className="kb-notif-type">
                {(n.type || '').replace(/_/g, ' ')}
              </span>
              <span className="kb-notif-date">
                {new Date(n.createdAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div className="kb-notif-title">{n.title}</div>
            <p className="kb-notif-msg">{n.message}</p>
            {!n.isRead && (
              <button
                type="button"
                className="kb-btn-link"
                onClick={() => handleMarkRead(n._id)}
              >
                Mark as read
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );

  if (mode === 'panel') {
    return <div className="sfl-card">{renderFeed()}</div>;
  }

  return (
    <div className="kb-notif-dropdown-wrap">
      <button
        type="button"
        className="kb-nav-btn kb-notif-trigger"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
      >
        <span>Notifications</span>
        {unreadCount > 0 && <span className="kb-cart-badge">{unreadCount}</span>}
      </button>

      {open && (
        <div className="kb-notif-dropdown">
          {renderFeed()}
        </div>
      )}
    </div>
  );
}

export default NotificationCenter;
