import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import API from '../api/axios';
import Avatar from './Avatar';
import './StoryAudienceDialog.css';

export default function StoryAudienceDialog({ story, onClose }) {
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    API.get(`/stories/${story._id}/audience`)
      .then(({ data }) => {
        if (!active) return;
        setUsers(data.users);
        setSelectedIds(data.hiddenUserIds);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load your followers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [story._id]);

  const filteredUsers = useMemo(() => users.filter((user) =>
    `${user.username} ${user.fullName || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [search, users]);

  const toggleUser = (userId) => {
    setSelectedIds((ids) => ids.includes(userId)
      ? ids.filter((id) => id !== userId)
      : [...ids, userId]);
  };

  const saveAudience = async () => {
    setSaving(true);
    setError('');
    try {
      await API.patch(`/stories/${story._id}/hidden-users`, { userIds: selectedIds });
      onClose();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update story visibility.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="story-audience__backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="story-audience" role="dialog" aria-modal="true" aria-labelledby="story-audience-title">
        <header className="story-audience__header">
          <div>
            <h2 id="story-audience-title">Hide story from</h2>
            <p>Selected followers won’t be able to view this story.</p>
          </div>
          <button type="button" aria-label="Close audience settings" onClick={onClose} disabled={saving}>
            <X size={20} />
          </button>
        </header>
        <label className="story-audience__search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search followers"
            aria-label="Search followers"
          />
        </label>
        {error && <p className="story-audience__error" role="alert">{error}</p>}
        <div className="story-audience__users">
          {loading ? (
            <p className="story-audience__empty">Loading followers…</p>
          ) : filteredUsers.length ? filteredUsers.map((user) => {
            const selected = selectedIds.includes(user._id);
            return (
              <button
                type="button"
                key={user._id}
                className={`story-audience__user ${selected ? 'story-audience__user--selected' : ''}`}
                onClick={() => toggleUser(user._id)}
                aria-pressed={selected}
              >
                <Avatar src={user.profilePic} name={user.username} className="story-audience__avatar" />
                <span className="story-audience__user-info">
                  <strong>@{user.username}</strong>
                  <small>{user.fullName || 'PinaXOM member'}</small>
                </span>
                {selected && <Check size={18} aria-label="Hidden from this follower" />}
              </button>
            );
          }) : (
            <p className="story-audience__empty">
              {users.length ? 'No followers match your search.' : 'You don’t have followers to hide this story from.'}
            </p>
          )}
        </div>
        <footer className="story-audience__footer">
          <span>{selectedIds.length} hidden</span>
          <button type="button" onClick={saveAudience} disabled={loading || saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </footer>
      </section>
    </div>
  );
}
