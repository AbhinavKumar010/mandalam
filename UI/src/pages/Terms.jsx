import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './Terms.css';
import API from '../api/axios';

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    return {};
  }
};

export default function Terms() {
  const [terms, setTerms] = useState(null);
  const [user, setUser] = useState(readStoredUser);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = Boolean(localStorage.getItem('token'));
  const requiresAcceptance = isLoggedIn && terms && user.termsVersion !== terms.version;

  useEffect(() => {
    API.get('/terms')
      .then(({ data }) => setTerms(data))
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Could not load the current terms.');
      })
      .finally(() => setLoading(false));
  }, []);

  const acceptTerms = async () => {
    if (!terms || !acceptedTerms) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await API.post('/auth/terms/accept', { version: terms.version });
      const updatedUser = {
        ...user,
        termsVersion: data.termsVersion,
        termsAcceptedAt: data.termsAcceptedAt,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not record your acceptance.');
      if (requestError.response?.data?.code === 'TERMS_VERSION_CHANGED') {
        setAcceptedTerms(false);
        try {
          const { data } = await API.get('/terms');
          setTerms(data);
        } catch (refreshError) {
          setError(refreshError.response?.data?.message || 'Could not load the latest terms.');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="terms-page">
      <article className="terms-card">
        <Link to={isLoggedIn ? '/' : '/register'} className="terms-back">
          {isLoggedIn ? 'Back to Chalchitra' : 'Back to sign up'}
        </Link>
        <p className="terms-eyebrow">CHALCHITRA</p>
        <h1>Terms of Service</h1>
        {terms?.effectiveAt && (
          <p className="terms-updated">Effective {new Date(terms.effectiveAt).toLocaleDateString()}</p>
        )}
        {loading ? (
          <p className="terms-state">Loading current terms…</p>
        ) : error && !terms ? (
          <p className="terms-error" role="alert">{error}</p>
        ) : (
          <>
            <div className="terms-content">
              {(terms?.content || '').split(/\n\s*\n/).filter(Boolean).map((section, index) => {
                const [heading, ...paragraph] = section.split('\n');
                return paragraph.length ? (
                  <section key={`${heading}-${index}`} className="terms-section">
                    <h2>{heading}</h2>
                    <p>{paragraph.join('\n')}</p>
                  </section>
                ) : (
                  <p key={`paragraph-${index}`} className="terms-paragraph">{heading}</p>
                );
              })}
            </div>
            {requiresAcceptance ? (
              <div className="terms-acceptance">
                <label>
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                  />
                  <span>I have read and agree to the current Terms of Service.</span>
                </label>
                <button type="button" onClick={acceptTerms} disabled={!acceptedTerms || saving}>
                  {saving ? 'Saving…' : 'Accept and continue'}
                </button>
              </div>
            ) : isLoggedIn ? (
              <p className="terms-accepted" role="status">You have accepted the current version.</p>
            ) : null}
            {error && terms && <p className="terms-error" role="alert">{error}</p>}
          </>
        )}
      </article>
    </main>
  );
}
