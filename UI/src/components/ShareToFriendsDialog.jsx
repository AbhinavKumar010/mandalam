import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Search, Send, X } from 'lucide-react';
import API from '../api/axios';
import { sharePost } from '../api/sharePost';
import Avatar from './Avatar';
import './ShareToFriendsDialog.css';

export default function ShareToFriendsDialog({ post, mediaLabel = 'post', onClose, onShared }) {
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [sentIds, setSentIds] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  }, []);

  useEffect(() => {
    let active = true;
    API.get('/chat/users')
      .then(({ data }) => {
        if (active) setUsers(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load friends.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const shareUrl = new URL(`/?post=${encodeURIComponent(post._id)}`, window.location.origin).toString();
  const filteredUsers = users.filter((user) =>
    `${user.username} ${user.fullName || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  const toggleRecipient = (userId) => {
    setSelectedIds((ids) => ids.includes(userId)
      ? ids.filter((id) => id !== userId)
      : [...ids, userId]);
  };

  const copyLink = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard is unavailable');
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setError('');
    } catch {
      setError('Could not copy the link in this browser.');
    }
  };

  const shareOutsideApp = async () => {
    try {
      await sharePost(post);
    } catch (shareError) {
      if (shareError.name !== 'AbortError') setError('Could not open the share sheet.');
    }
  };

  const sendToFriends = async (event) => {
    event.preventDefault();
    const recipients = users.filter((user) => selectedIds.includes(user._id) && !sentIds.includes(user._id));
    if (!recipients.length) return;

    setSending(true);
    setError('');
    const succeeded = [];
    const failed = [];
    const text = `Check out this ${mediaLabel}:\n${shareUrl}`;

    for (const recipient of recipients) {
      const roomId = [currentUser._id, recipient._id].sort().join('__');
      try {
        await API.post('/chat/send', { roomId, recipientId: recipient._id, text });
        succeeded.push(recipient);
      } catch {
        failed.push(recipient.username);
      }
    }

    setSentIds((ids) => [...ids, ...succeeded.map((user) => user._id)]);
    if (succeeded.length) onShared?.(`Shared with ${succeeded.length} friend${succeeded.length === 1 ? '' : 's'}.`);
    if (failed.length) setError(`Could not share with: ${failed.join(', ')}. You can retry those recipients.`);
    setSending(false);
  };

  return (
    <div className="share-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title">
        <header className="share-dialog__header">
          <div>
            <p className="share-dialog__eyebrow">SEND IN CHAT</p>
            <h2 id="share-dialog-title">Share {mediaLabel}</h2>
          </div>
          <button type="button" aria-label="Close share dialog" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="share-dialog__quick-actions">
          <button type="button" onClick={copyLink}><Copy size={16} />{copied ? 'Link copied' : 'Copy link'}</button>
          {navigator.share && <button type="button" onClick={shareOutsideApp}><Send size={16} />More options</button>}
        </div>
        <label className="share-dialog__search">
          <Search size={16} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search friends" />
        </label>
        {error && <p className="share-dialog__error" role="alert">{error}</p>}
        <div className="share-dialog__users">
          {loading ? <p className="share-dialog__empty">Loading friends…</p> : filteredUsers.length ? filteredUsers.map((user) => {
            const isSent = sentIds.includes(user._id);
            const isSelected = selectedIds.includes(user._id);
            return (
              <button
                type="button"
                key={user._id}
                className={`share-dialog__user ${isSelected ? 'share-dialog__user--selected' : ''}`}
                onClick={() => !isSent && toggleRecipient(user._id)}
                disabled={isSent}
                aria-pressed={isSelected}
              >
                <Avatar src={user.profilePic} name={user.username} alt={user.username} className="share-dialog__avatar" />
                <span className="share-dialog__user-info">
                  <strong>@{user.username}</strong>
                  <small>{user.fullName || 'Chalchitra member'}</small>
                </span>
                {isSent ? <span className="share-dialog__sent">Sent</span> : isSelected && <Check size={18} />}
              </button>
            );
          }) : <p className="share-dialog__empty">{users.length ? 'No friends match your search.' : 'No friends to share with yet.'}</p>}
        </div>
        <footer className="share-dialog__footer">
          <span>{selectedIds.filter((id) => !sentIds.includes(id)).length} selected</span>
          <button type="button" onClick={sendToFriends} disabled={sending || !selectedIds.some((id) => !sentIds.includes(id))}>
            <Send size={15} />{sending ? 'Sending…' : 'Send'}
          </button>
        </footer>
      </section>
    </div>
  );
}
