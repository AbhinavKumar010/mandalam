import React, { useEffect, useState } from 'react';
import './Register.css';
import { Link, useNavigate } from 'react-router-dom';
import API from '../api/axios';

export default function Register() {
  const [formData, setFormData] = useState({ username: '', fullName: '', email: '', password: '' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsVersion, setTermsVersion] = useState('');
  const [termsLoading, setTermsLoading] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    API.get('/terms')
      .then(({ data }) => setTermsVersion(data.version))
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Could not load the current terms.');
      })
      .finally(() => setTermsLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await API.post('/auth/register', { ...formData, acceptedTerms, termsVersion });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data));
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
      if (err.response?.data?.code === 'TERMS_VERSION_CHANGED') {
        setAcceptedTerms(false);
        setTermsLoading(true);
        try {
          const { data } = await API.get('/terms');
          setTermsVersion(data.version);
        } catch (requestError) {
          setError(requestError.response?.data?.message || 'Could not load the current terms.');
        } finally {
          setTermsLoading(false);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      <div className="register-page__card">
        <h1 className="register-page__brand">Chalchitra</h1>
        <p className="register-page__intro">
          Sign up to see photos and videos from your friends.
        </p>
        {error && <p className="register-page__error">{error}</p>}
        <form onSubmit={handleSubmit} className="register-page__form">
          <input
            type="email"
            placeholder="Email"
            required
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="register-page__input"
          />
          <input
            type="text"
            placeholder="Full Name"
            value={formData.fullName}
            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
            className="register-page__input"
          />
          <input
            type="text"
            placeholder="Username"
            required
            value={formData.username}
            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
            className="register-page__input"
          />
          <input
            type="password"
            placeholder="Password"
            required
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            className="register-page__input"
          />
          <label className="register-page__terms">
            <input
              type="checkbox"
              required
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              disabled={termsLoading || !termsVersion}
            />
            <span>I agree to the <Link to="/terms" className="register-page__link">Terms of Service</Link>.</span>
          </label>
          <button
            type="submit"
            disabled={loading || termsLoading || !termsVersion || !acceptedTerms}
            className="register-page__submit"
          >
            {loading ? 'Signing up...' : termsLoading ? 'Loading terms...' : 'Sign up'}
          </button>
        </form>
        <p className="register-page__footer">
          Have an account?{' '}
          <Link to="/login" className="register-page__link">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}