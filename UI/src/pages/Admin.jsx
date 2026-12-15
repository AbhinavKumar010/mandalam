import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Users, Flag, RefreshCw, Search, UserRoundX, Megaphone, FileText, LayoutDashboard } from 'lucide-react';
import API from '../api/axios';
import Avatar from '../components/Avatar';
import Sidebar from '../components/Sidebar';
import BottomNav from '../components/BottomNav';
import './Admin.css';

const reportContent = (report) => {
  if (report.targetType === 'profile') return report.targetUser?.fullName || `@${report.targetUser?.username || 'unknown user'}`;
  if (report.targetType === 'post') return report.targetPost?.caption || 'Post with no caption';
  if (report.targetType === 'message') {
    const message = report.targetMessage;
    if (!message) return 'Reported message is no longer available';
    if (message.text) return message.text;
    if (message.messageType === 'image') return 'Image message';
    if (message.messageType === 'voice') return 'Voice message';
    if (message.messageType === 'gif') return 'GIF message';
    return 'Reported message';
  }
  const comment = report.targetPost?.comments?.find((item) => item._id === report.targetId);
  return comment?.text || 'Reported comment';
};

const statusLabel = (user) => {
  if (user.isDeactivated) return 'Deactivated';
  if (user.isSuspended) return 'Suspended';
  return 'Active';
};

const sections = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'reports', label: 'Reports', icon: Flag },
  { key: 'inquiries', label: 'Promotion requests', icon: Megaphone },
  { key: 'terms', label: 'Terms', icon: FileText },
];

export default function Admin() {
  const [activeSection, setActiveSection] = useState('overview');
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [overview, setOverview] = useState({
    totalUsers: 0,
    activeUsers: 0,
    suspendedUsers: 0,
    deactivatedUsers: 0,
    openReports: 0,
    newAdInquiries: 0,
  });
  const [adInquiries, setAdInquiries] = useState([]);
  const [newAdInquiries, setNewAdInquiries] = useState(0);
  const [inquiryStatus, setInquiryStatus] = useState('all');
  const [inquiriesPage, setInquiriesPage] = useState(1);
  const [inquiriesPages, setInquiriesPages] = useState(1);
  const [reportStatus, setReportStatus] = useState('open');
  const [search, setSearch] = useState('');
  const [usersPage, setUsersPage] = useState(1);
  const [usersPages, setUsersPages] = useState(1);
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsPages, setReportsPages] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState('');
  const [termsDraft, setTermsDraft] = useState('');
  const [termsOriginal, setTermsOriginal] = useState('');
  const [termsLoading, setTermsLoading] = useState(true);
  const [termsSaving, setTermsSaving] = useState(false);
  const [termsError, setTermsError] = useState('');

  const beginDashboardLoad = () => {
    setLoading(true);
    setError('');
  };

  const loadDashboard = useCallback(async () => {
    try {
      const [overviewResponse, userResponse, reportResponse, inquiryResponse] = await Promise.all([
        API.get('/admin/overview'),
        API.get('/admin/users', { params: { search, limit: 50, page: usersPage } }),
        API.get('/admin/reports', { params: { status: reportStatus, limit: 50, page: reportsPage } }),
        API.get('/admin/ad-inquiries', {
          params: { limit: 25, page: inquiriesPage, status: inquiryStatus },
        }),
      ]);
      setOverview(overviewResponse.data);
      setUsers(userResponse.data.users);
      setUsersPages(userResponse.data.pages);
      setReports(reportResponse.data.reports);
      setReportsPages(reportResponse.data.pages);
      setAdInquiries(inquiryResponse.data.inquiries);
      setNewAdInquiries(inquiryResponse.data.newCount);
      setInquiriesPages(inquiryResponse.data.pages);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load the admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [inquiryStatus, inquiriesPage, reportStatus, reportsPage, search, usersPage]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    API.get('/admin/terms')
      .then(({ data }) => {
        setTermsDraft(data.content);
        setTermsOriginal(data.content);
      })
      .catch((requestError) => {
        setTermsError(requestError.response?.data?.message || 'Could not load the terms editor.');
      })
      .finally(() => setTermsLoading(false));
  }, []);

  const performAction = async (id, action, callback) => {
    setWorkingId(id);
    beginDashboardLoad();
    setError('');
    try {
      await callback();
      await loadDashboard();
    } catch (requestError) {
      const message = requestError.response?.data?.message || (
        requestError.request
          ? 'Cannot reach the backend. Start or restart the server on port 5000.'
          : requestError.message || 'The moderation action failed.'
      );
      console.error('Admin moderation request failed:', requestError.response?.data || requestError.message);
      setError(message);
    } finally {
      setWorkingId('');
    }
  };

  const changeReportStatus = (report, status) => performAction(
    report._id,
    status,
    () => API.patch(`/admin/reports/${report._id}/status`, { status })
  );

  const removeReportedContent = (report) => {
    if (!window.confirm('Remove this reported content? This cannot be undone.')) return;
    return performAction(
      report._id,
      'remove-content',
      () => API.post(`/admin/reports/${report._id}/remove-content`)
    );
  };

  const changeUserStatus = (user, action) => {
    const prompts = {
      suspend: `Suspend @${user.username}? They will lose access until restored.`,
      restore: `Restore access for @${user.username}?`,
      deactivate: `Deactivate @${user.username}? Their profile and content will be hidden until reactivated.`,
      reactivate: `Reactivate @${user.username}?`,
    };
    if (!window.confirm(prompts[action])) return;
    return performAction(
      user._id,
      action,
      () => API.patch(`/admin/users/${user._id}/status`, { action })
    );
  };

  const changeAdInquiryStatus = (inquiry, status) => performAction(
    inquiry._id,
    status,
    () => API.patch(`/admin/ad-inquiries/${inquiry._id}/status`, { status })
  );

  const publishTerms = async () => {
    if (termsDraft.trim().length < 50 || termsDraft.trim().length > 20000) {
      setTermsError('Terms must be between 50 and 20,000 characters.');
      return;
    }
    if (!window.confirm('Publishing updated terms will require every user, including you, to accept the new version. Continue?')) return;

    setTermsSaving(true);
    setTermsError('');
    try {
      await API.put('/admin/terms', { content: termsDraft });
      navigate('/terms', { replace: true });
    } catch (requestError) {
      setTermsError(requestError.response?.data?.message || 'Could not publish the updated terms.');
    } finally {
      setTermsSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <Sidebar />
      <main className="admin-page__main">
        <header className="admin-page__header">
          <div className="admin-page__heading">
            <span className="admin-page__icon"><ShieldCheck size={22} /></span>
            <div>
              <p className="admin-page__eyebrow">CHALCHITRA MODERATION</p>
              <h1>Admin dashboard</h1>
              <p>Platform activity, moderation, promotion inquiries, and policies.</p>
            </div>
          </div>
          <button type="button" className="admin-page__refresh" onClick={() => {
            beginDashboardLoad();
            loadDashboard();
          }} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
        </header>

        {error && <p className="admin-page__error" role="alert">{error}</p>}

        <nav className="admin-tabs" role="tablist" aria-label="Admin sections">
          {sections.map(({ key, label, icon: Icon }) => (
            <button
              type="button"
              key={key}
              role="tab"
              aria-selected={activeSection === key}
              className={`admin-tab ${activeSection === key ? 'admin-tab--active' : ''}`}
              onClick={() => setActiveSection(key)}
            >
              <Icon size={16} />
              {label}
              {key === 'inquiries' && newAdInquiries > 0 && <span className="admin-tab__badge">{newAdInquiries}</span>}
            </button>
          ))}
        </nav>

        {activeSection === 'overview' && (
          <section className="admin-stats" aria-label="Platform overview">
            {[
              ['Total users', overview.totalUsers],
              ['Active users', overview.activeUsers],
              ['Suspended', overview.suspendedUsers],
              ['Deactivated', overview.deactivatedUsers],
              ['Open reports', overview.openReports],
              ['New promotion requests', overview.newAdInquiries],
            ].map(([label, count]) => (
              <article className="admin-stat" key={label}>
                <span>{label}</span>
                <strong>{count}</strong>
              </article>
            ))}
          </section>
        )}

        {activeSection === 'inquiries' && (
        <section className="admin-panel">
          <div className="admin-panel__header">
            <div className="admin-panel__title"><Megaphone size={17} /><h2>Promotion requests</h2></div>
            <div className="admin-inquiry-controls">
              <select
                value={inquiryStatus}
                aria-label="Filter promotion requests"
                onChange={(event) => {
                  beginDashboardLoad();
                  setInquiryStatus(event.target.value);
                  setInquiriesPage(1);
                }}
              >
                <option value="all">All requests</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="closed">Closed</option>
              </select>
              <span className="admin-status admin-status--active">{newAdInquiries} new</span>
            </div>
          </div>
          {loading ? <p className="admin-panel__empty">Loading requests…</p> : adInquiries.length === 0 ? (
            <p className="admin-panel__empty">No promotion requests yet.</p>
          ) : (
            <div className="admin-ad-list">
              {adInquiries.map((inquiry) => (
                <article className="admin-ad" key={inquiry._id}>
                  <div className="admin-ad__top">
                    <strong>{inquiry.productName}</strong>
                    <span className={`admin-status admin-status--${inquiry.status}`}>{inquiry.status}</span>
                  </div>
                  <p className="admin-ad__meta">
                    From @{inquiry.user?.username || 'deleted user'} ·{' '}
                    <a href={`mailto:${inquiry.contactEmail}`}>{inquiry.contactEmail}</a> · {new Date(inquiry.createdAt).toLocaleString()}
                  </p>
                  <p className="admin-ad__description">{inquiry.description}</p>
                  <a href={inquiry.destinationUrl} target="_blank" rel="noopener noreferrer" className="admin-ad__link">
                    {inquiry.destinationUrl}
                  </a>
                  <div className="admin-ad__actions">
                    {inquiry.status === 'new' && (
                      <button type="button" className="admin-button" disabled={workingId === inquiry._id} onClick={() => changeAdInquiryStatus(inquiry, 'contacted')}>Mark contacted</button>
                    )}
                    {inquiry.status !== 'closed' ? (
                      <button type="button" className="admin-button admin-button--danger" disabled={workingId === inquiry._id} onClick={() => changeAdInquiryStatus(inquiry, 'closed')}>Close</button>
                    ) : (
                      <button type="button" className="admin-button" disabled={workingId === inquiry._id} onClick={() => changeAdInquiryStatus(inquiry, 'new')}>Reopen</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          {inquiriesPages > 1 && (
            <div className="admin-pagination">
              <button type="button" className="admin-button" disabled={inquiriesPage <= 1 || loading} onClick={() => {
                beginDashboardLoad();
                setInquiriesPage((page) => page - 1);
              }}>Previous</button>
              <span>Page {inquiriesPage} of {inquiriesPages}</span>
              <button type="button" className="admin-button" disabled={inquiriesPage >= inquiriesPages || loading} onClick={() => {
                beginDashboardLoad();
                setInquiriesPage((page) => page + 1);
              }}>Next</button>
            </div>
          )}
        </section>
        )}

        {activeSection === 'terms' && (
        <section className="admin-panel">
          <div className="admin-panel__header">
            <div className="admin-panel__title"><FileText size={17} /><h2>Terms of Service</h2></div>
          </div>
          <div className="admin-terms">
            <p>Publishing changed terms requires every account to review and accept the new version before using the app.</p>
            {termsLoading ? (
              <p className="admin-panel__empty">Loading terms…</p>
            ) : (
              <>
                <textarea
                  value={termsDraft}
                  onChange={(event) => {
                    setTermsDraft(event.target.value);
                    setTermsError('');
                  }}
                  maxLength={20000}
                  rows={16}
                  aria-label="Terms of Service content"
                />
                <div className="admin-terms__footer">
                  <span>{termsDraft.length} / 20,000 characters</span>
                  <button
                    type="button"
                    className="admin-button admin-button--primary"
                    disabled={termsSaving || termsLoading || termsDraft.trim() === termsOriginal.trim()}
                    onClick={publishTerms}
                  >
                    {termsSaving ? 'Publishing…' : 'Publish terms'}
                  </button>
                </div>
              </>
            )}
            {termsError && <p className="admin-page__error" role="alert">{termsError}</p>}
          </div>
        </section>
        )}

        {activeSection === 'reports' && (
        <section className="admin-panel">
          <div className="admin-panel__header">
            <div className="admin-panel__title"><Flag size={17} /><h2>Reports</h2></div>
            <select value={reportStatus} onChange={(event) => {
              beginDashboardLoad();
              setReportStatus(event.target.value);
              setReportsPage(1);
            }} aria-label="Filter reports">
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
          {loading ? <p className="admin-panel__empty">Loading reports…</p> : reports.length === 0 ? (
            <p className="admin-panel__empty">No {reportStatus} reports.</p>
          ) : (
            <div className="admin-report-list">
              {reports.map((report) => (
                <article className="admin-report" key={report._id}>
                  <div className="admin-report__top">
                    <span className="admin-report__type">
                      {report.targetType === 'post' && report.targetPost?.mediaType === 'video' ? 'Reel' : report.targetType} report
                    </span>
                    <time>{new Date(report.createdAt).toLocaleString()}</time>
                  </div>
                  <p className="admin-report__reason">{report.reason.replaceAll('_', ' ')}</p>
                  <p className="admin-report__content">{reportContent(report)}</p>
                  {report.targetType === 'message' && report.targetMessage?.mediaUrl && (
                    <a
                      className="admin-report__media-link"
                      href={report.targetMessage.mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open reported media
                    </a>
                  )}
                  <p className="admin-report__meta">
                    Reported by @{report.reporter?.username || 'unknown'} · About @{report.targetUser?.username || 'unknown'}
                  </p>
                  {report.details && <p className="admin-report__details">{report.details}</p>}
                  <div className="admin-report__actions">
                    {report.status === 'open' && report.targetType !== 'profile' && (
                      <button
                        type="button"
                        className="admin-button admin-button--danger"
                        disabled={workingId === report._id}
                        onClick={() => removeReportedContent(report)}
                      >
                        {report.targetType === 'post' && report.targetPost?.mediaType === 'video' ? 'Remove Reel' : 'Remove content'}
                      </button>
                    )}
                    {report.status === 'open' ? (
                      <>
                        <button
                          type="button"
                          className="admin-button"
                          disabled={workingId === report._id}
                          onClick={() => changeReportStatus(report, 'dismissed')}
                        >Dismiss</button>
                        <button
                          type="button"
                          className="admin-button admin-button--primary"
                          disabled={workingId === report._id}
                          onClick={() => changeReportStatus(report, 'resolved')}
                        >Resolve</button>
                      </>
                    ) : (
                      <span className={`admin-status admin-status--${report.status}`}>{report.status}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          {reportsPages > 1 && (
            <div className="admin-pagination">
              <button type="button" className="admin-button" disabled={reportsPage <= 1 || loading} onClick={() => {
                beginDashboardLoad();
                setReportsPage((page) => page - 1);
              }}>Previous</button>
              <span>Page {reportsPage} of {reportsPages}</span>
              <button type="button" className="admin-button" disabled={reportsPage >= reportsPages || loading} onClick={() => {
                beginDashboardLoad();
                setReportsPage((page) => page + 1);
              }}>Next</button>
            </div>
          )}
        </section>
        )}

        {activeSection === 'users' && (
        <section className="admin-panel">
          <div className="admin-panel__header">
            <div className="admin-panel__title"><Users size={17} /><h2>Profiles</h2></div>
            <label className="admin-search">
              <Search size={16} />
              <input
                type="search"
                placeholder="Search username or email"
                value={search}
                onChange={(event) => {
                  beginDashboardLoad();
                  setSearch(event.target.value);
                  setUsersPage(1);
                }}
              />
            </label>
          </div>
          {loading ? <p className="admin-panel__empty">Loading profiles…</p> : users.length === 0 ? (
            <p className="admin-panel__empty">No profiles found.</p>
          ) : (
            <div className="admin-user-list">
              {users.map((user) => (
                <article className="admin-user" key={user._id}>
                  <Avatar src={user.profilePic} name={user.username} alt={user.username} className="admin-user__avatar" />
                  <div className="admin-user__details">
                    <strong>@{user.username}</strong>
                    <span>{user.fullName || user.email}</span>
                    <small>Joined {new Date(user.createdAt).toLocaleDateString()}</small>
                  </div>
                  {user.isAdmin ? (
                    <span className="admin-status admin-status--admin">Admin</span>
                  ) : (
                    <span className={`admin-status admin-status--${user.isDeactivated ? 'deactivated' : user.isSuspended ? 'suspended' : 'active'}`}>
                      {statusLabel(user)}
                    </span>
                  )}
                  {!user.isAdmin && (
                    <div className="admin-user__actions">
                      {user.isDeactivated ? (
                        <button type="button" className="admin-button" disabled={workingId === user._id} onClick={() => changeUserStatus(user, 'reactivate')}>Reactivate</button>
                      ) : (
                        <>
                          <button type="button" className="admin-button" disabled={workingId === user._id} onClick={() => changeUserStatus(user, user.isSuspended ? 'restore' : 'suspend')}>
                            {user.isSuspended ? 'Restore' : 'Suspend'}
                          </button>
                          <button type="button" className="admin-button admin-button--danger" disabled={workingId === user._id} onClick={() => changeUserStatus(user, 'deactivate')}>
                            <UserRoundX size={14} /> Deactivate
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          {usersPages > 1 && (
            <div className="admin-pagination">
              <button type="button" className="admin-button" disabled={usersPage <= 1 || loading} onClick={() => {
                beginDashboardLoad();
                setUsersPage((page) => page - 1);
              }}>Previous</button>
              <span>Page {usersPage} of {usersPages}</span>
              <button type="button" className="admin-button" disabled={usersPage >= usersPages || loading} onClick={() => {
                beginDashboardLoad();
                setUsersPage((page) => page + 1);
              }}>Next</button>
            </div>
          )}
        </section>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
