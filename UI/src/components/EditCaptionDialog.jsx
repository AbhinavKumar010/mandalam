import React, { useState } from 'react';
import { X } from 'lucide-react';
import API from '../api/axios';
import './EditCaptionDialog.css';

export default function EditCaptionDialog({ post, onClose, onSaved }) {
  const [caption, setCaption] = useState(post.caption || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const saveCaption = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { data } = await API.patch(`/posts/${post._id}`, { caption });
      onSaved(data.caption);
      onClose();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update the caption.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="edit-caption-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section className="edit-caption-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-caption-title">
        <header className="edit-caption-dialog__header">
          <h2 id="edit-caption-title">Edit caption</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close caption editor">
            <X size={20} />
          </button>
        </header>
        <form onSubmit={saveCaption} className="edit-caption-dialog__form">
          <label htmlFor="edit-caption-input">Caption</label>
          <textarea
            id="edit-caption-input"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={2200}
            rows={6}
            autoFocus
          />
          <span className="edit-caption-dialog__count">{caption.length}/2200</span>
          {error && <p className="edit-caption-dialog__error" role="alert">{error}</p>}
          <div className="edit-caption-dialog__actions">
            <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
