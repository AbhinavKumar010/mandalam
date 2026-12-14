import React, { useEffect, useState } from 'react';
import './Notifications.css';
import { useSearchParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import MobileHeader from '../components/MobileHeader';
import BottomNav from '../components/BottomNav';
import Avatar from '../components/Avatar';
import API from '../api/axios';
import { resolveMediaUrl } from '../api/mediaUrl';

export default function Notifications() {
  const [searchParams] = useSearchParams();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [workingIds, setWorkingIds] = useState([]);
  const typeFilter = searchParams.get('type');
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    const loadNotifications = async () => {
      try {
        const { data } = await API.get('/notifications');
        setNotifications(data);
        await API.patch('/notifications/read');
        setNotifications(data.map((item) => ({ ...item, isRead: true })));
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'Could not load notifications.');
      } finally {
        setLoading(false);
      }
    };
    loadNotifications();
  }, []);

  const visibleNotifications = notifications.filter((item) => !typeFilter || item.type === typeFilter);

  const reviewFollowRequest = async (item, action) => {
    setWorkingIds((ids) => [...ids, item._id]);
    setError('');
    try {
      await API.post(`/users/${currentUser._id}/follow-requests/${item.actor._id}`, { action });
      setNotifications((items) => items.map((notification) => notification._id === item._id
        ? { ...notification, followRequestStatus: action === 'accept' ? 'accepted' : 'declined' }
        : notification));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not review follow request.');
    } finally {
      setWorkingIds((ids) => ids.filter((id) => id !== item._id));
    }
  };

  const notificationText = {
    like: 'liked your post.',
    comment: 'commented on your post.',
    follow: 'started following you.',
    follow_request: 'requested to follow you.',
    follow_accepted: 'accepted your follow request.',
  };

  return (
    <div className="notifications-page">
      <MobileHeader />
      <div className="notifications-page__layout">
        <Sidebar />
        <main className="notifications-page__content">
          <h1 className="notifications-page__title">{typeFilter === 'like' ? 'Likes' : typeFilter === 'comment' ? 'Comments' : 'Notifications'}</h1>
          {loading && <p className="notifications-page__state">Loading notifications...</p>}
          {!loading && error && <p role="alert" className="notifications-page__state notifications-page__state--error">{error}</p>}
          {!loading && !error && visibleNotifications.length === 0 && (
            <p className="notifications-page__state">No activity yet.</p>
          )}
          {!loading && visibleNotifications.map((item) => (
            <article key={item._id} className={`notification-item ${item.isRead ? '' : 'notification-item--unread'}`}>
              <Avatar src={item.actor?.profilePic} name={item.actor?.username} className="notification-item__avatar" />
              <p className="notification-item__text">
                <span className="notification-item__actor">{item.actor?.username || 'A user'}</span>{' '}
                {notificationText[item.type] || 'interacted with you.'}
                <span className="notification-item__date">{new Date(item.createdAt).toLocaleDateString()}</span>
              </p>
              {(item.post?.mediaUrl || item.post?.videoUrl || item.post?.imageUrl) && (
                <img
                  src={resolveMediaUrl(item.post.mediaUrl || item.post.videoUrl || item.post.imageUrl)}
                  alt={item.post.caption || 'Post'}
                  className="notification-item__post"
                />
              )}
              {item.type === 'follow_request' && item.followRequestStatus === 'pending' && (
                <div className="notification-item__actions">
                  <button type="button" disabled={workingIds.includes(item._id)} onClick={() => reviewFollowRequest(item, 'decline')}>Decline</button>
                  <button type="button" disabled={workingIds.includes(item._id)} onClick={() => reviewFollowRequest(item, 'accept')}>Accept</button>
                </div>
              )}
              {item.type === 'follow_request' && item.followRequestStatus !== 'pending' && (
                <span className="notification-item__request-status">{item.followRequestStatus}</span>
              )}
            </article>
          ))}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}