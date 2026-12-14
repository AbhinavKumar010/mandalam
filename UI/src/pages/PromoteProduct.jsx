import React, { useState } from 'react';
import './PromoteProduct.css';
import { Link } from 'react-router-dom';
import { ArrowLeft, Megaphone } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import MobileHeader from '../components/MobileHeader';
import BottomNav from '../components/BottomNav';
import API from '../api/axios';

const getAccountEmail = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}').email || '';
  } catch {
    return '';
  }
};

export default function PromoteProduct() {
  const [form, setForm] = useState({
    productName: '',
    description: '',
    destinationUrl: '',
    contactEmail: getAccountEmail(),
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
    setSuccess('');
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    setSending(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await API.post('/ad-inquiries', form);
      setSuccess(data.message);
      setForm((current) => ({
        ...current,
        productName: '',
        description: '',
        destinationUrl: '',
      }));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not send your request.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="promote-page">
      <MobileHeader />
      <div className="promote-page__layout">
        <Sidebar />
        <main className="promote-page__content">
          <Link to="/profile" className="promote-page__back"><ArrowLeft size={17} /> Profile</Link>
          <section className="promote-card">
            <div className="promote-card__heading">
              <span><Megaphone size={20} /></span>
              <div>
                <p className="promote-card__eyebrow">FOR CREATORS AND BUSINESSES</p>
                <h1>Promote a product</h1>
              </div>
            </div>
            <p className="promote-card__intro">
              Tell the admin team about your product or promotion. This sends an inquiry only; it will not create or publish an ad.
            </p>
            <form className="promote-form" onSubmit={submitRequest}>
              <label>
                Product or brand name
                <input
                  name="productName"
                  value={form.productName}
                  onChange={updateField}
                  maxLength={100}
                  required
                />
              </label>
              <label>
                What would you like to promote?
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  maxLength={2000}
                  rows={5}
                  required
                />
              </label>
              <label>
                Product or website link
                <input
                  name="destinationUrl"
                  type="url"
                  placeholder="https://example.com"
                  value={form.destinationUrl}
                  onChange={updateField}
                  maxLength={2048}
                  required
                />
              </label>
              <label>
                Contact email
                <input
                  name="contactEmail"
                  type="email"
                  value={form.contactEmail}
                  onChange={updateField}
                  maxLength={254}
                  required
                />
              </label>
              <p className="promote-form__note">
                Submissions are reviewed by the admin team, who can contact you using the details above.
              </p>
              {error && <p className="promote-form__message promote-form__message--error" role="alert">{error}</p>}
              {success && <p className="promote-form__message" role="status">{success}</p>}
              <button type="submit" disabled={sending}>
                {sending ? 'Sending…' : 'Send promotion request'}
              </button>
            </form>
          </section>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
