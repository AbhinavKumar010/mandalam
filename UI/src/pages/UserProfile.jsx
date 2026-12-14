import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flag, LockKeyhole } from 'lucide-react';
import API from '../api/axios';
import Avatar from '../components/Avatar';
import BottomNav from '../components/BottomNav';
import ReportDialog from '../components/ReportDialog';
import Sidebar from '../components/Sidebar';
import { resolveMediaUrl } from '../api/mediaUrl';
import './UserProfile.css';

export default function UserProfile() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingFollow, setSavingFollow] = useState(false);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    API.get(`/users/${userId}`)
      .then(({ data }) => {
        if (!active) return;
        setProfile(data.user);
        setPosts(data.posts);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load this profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleFollow = async () => {
    if (!profile || savingFollow) return;
    setSavingFollow(true);
    setError('');
    try {
      const { data } = await API.put(`/users/${profile._id}/follow`);
      setProfile((current) => ({
        ...current,
        ...data,
        canViewPosts: current.isPrivate ? data.isFollowing : true,
      }));
      if (data.isFollowing) {
        const { data: refreshed } = await API.get(`/users/${profile._id}`);
        setProfile(refreshed.user);
        setPosts(refreshed.posts);
      } else if (profile.isPrivate) {
        setPosts([]);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update follow status.');
    } finally {
      setSavingFollow(false);
    }
  };

  return (
    <div className="user-profile-page">
      <Sidebar />
      <main className="user-profile">
        {loading ? <p className="user-profile__state">Loading profile…</p> : error && !profile ? (
          <div className="user-profile__state" role="alert">
            <p>{error}</p>
            <Link to="/">Back to feed</Link>
          </div>
        ) : profile ? (
          <>
            <header className="user-profile__header">
              <Avatar src={profile.profilePic} name={profile.username} alt={profile.username} className="user-profile__avatar" />
              <div className="user-profile__details">
                <div className="user-profile__identity">
                  <h1>@{profile.username}</h1>
                  {!profile.isOwner && (
                    <>
                      <button
                        type="button"
                        disabled={savingFollow}
                        className={`user-profile__follow ${profile.isFollowing ? 'user-profile__follow--following' : ''}`}
                        onClick={handleFollow}
                      >
                        {savingFollow ? 'Updating…' : profile.isFollowing ? 'Following' : profile.hasRequestedFollow ? 'Requested' : 'Follow'}
                      </button>
                      <button type="button" className="user-profile__report" onClick={() => setReportOpen(true)} aria-label="Report profile">
                        <Flag size={17} />
                      </button>
                    </>
                  )}
                </div>
                <div className="user-profile__counts">
                  <span><strong>{posts.length}</strong> posts</span>
                  <span><strong>{profile.followers}</strong> followers</span>
                  <span><strong>{profile.following}</strong> following</span>
                </div>
                <p className="user-profile__name">{profile.fullName || profile.username}</p>
                {profile.bio && <p className="user-profile__bio">{profile.bio}</p>}
              </div>
            </header>

            {error && <p className="user-profile__inline-error" role="alert">{error}</p>}
            {!profile.canViewPosts ? (
              <div className="user-profile__private">
                <span><LockKeyhole size={23} /></span>
                <h2>This account is private</h2>
                <p>Follow this account to see their photos and videos.</p>
              </div>
            ) : posts.length ? (
              <div className="user-profile__grid">
                {posts.map((post) => (
                  <Link key={post._id} to={`/?post=${post._id}`} className="user-profile__tile" aria-label="Open post">
                    {post.mediaType === 'video' || post.videoUrl ? (
                      <video src={resolveMediaUrl(post.mediaUrl || post.videoUrl)} muted playsInline preload="metadata" />
                    ) : (
                      <img src={resolveMediaUrl(post.mediaUrl || post.imageUrl)} alt={post.caption || 'Post'} loading="lazy" />
                    )}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="user-profile__state">No posts yet.</p>
            )}
          </>
        ) : null}
      </main>
      <BottomNav />
      {reportOpen && <ReportDialog target={{ type: 'profile', id: profile._id }} onClose={() => setReportOpen(false)} />}
    </div>
  );
}
