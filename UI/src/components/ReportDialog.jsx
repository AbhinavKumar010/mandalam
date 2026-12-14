import React, { useState } from 'react';
import { X } from 'lucide-react';
import API from '../api/axios';
import './ReportDialog.css';

const reasons = [
  ['spam', 'Spam or misleading'],
  ['harassment', 'Harassment or bullying'],
  ['hate', 'Hate speech'],
  ['violence', 'Violence or dangerous activity'],
  ['nudity', 'Nudity or sexual content'],
  ['scam', 'Scam or fraud'],
  ['other', 'Something else'],
];

export default function ReportDialog({ target, onClose }) {
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!target) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await API.post('/reports', {
        targetType: target.type,
        targetId: target.id,
        postId: target.postId,
        reason,
        details: details.trim(),
      });
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="report-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="report-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-dialog-title"
      >
        <header className="report-dialog__header">
          <div>
            <p className="report-dialog__eyebrow">COMMUNITY SAFETY</p>
            <h2 id="report-dialog-title">Report {target.type}</h2>
          </div>
          <button type="button" aria-label="Close report dialog" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {submitted ? (
          <div className="report-dialog__success" role="status">
            <p>Thanks. Your report was sent to the moderation team for review.</p>
            <button type="button" className="report-dialog__submit" onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="report-dialog__form">
            <label>
              Reason
              <select value={reason} onChange={(event) => setReason(event.target.value)}>
                {reasons.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </label>
            <label>
              Additional details <span>(optional)</span>
              <textarea
                value={details}
                maxLength={1000}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="Tell us what happened..."
                rows={4}
              />
            </label>
            {error && <p className="report-dialog__error" role="alert">{error}</p>}
            <div className="report-dialog__actions">
              <button type="button" className="report-dialog__cancel" onClick={onClose}>Cancel</button>
              <button type="submit" className="report-dialog__submit" disabled={submitting}>
                {submitting ? 'Sending…' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
