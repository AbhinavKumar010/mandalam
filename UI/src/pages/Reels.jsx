import React, { useEffect, useRef, useState } from 'react';
import './Reels.css';
import { Volume2, VolumeX, Play, Pause, Heart, MessageCircle, Send, Bookmark, Flag, X, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import BottomNav from '../components/BottomNav';
import Avatar from '../components/Avatar';
import API from '../api/axios';
import { resolveMediaUrl } from '../api/mediaUrl';
import { isPostSaved, setPostSaved } from '../api/savedPosts';
import ReportDialog from '../components/ReportDialog';
import ShareToFriendsDialog from '../components/ShareToFriendsDialog';
import EditCaptionDialog from '../components/EditCaptionDialog';

function ReelItem({ reel }) {
  const videoRef = useRef(null);
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
  const [likes, setLikes] = useState(reel.likes || []);
  const [comments, setComments] = useState(reel.comments || []);
  const [commentInput, setCommentInput] = useState('');
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [isSaved, setIsSaved] = useState(() => isPostSaved(reel._id));
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [caption, setCaption] = useState(reel.caption || '');
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const isLiked = likes.some((like) => String(like?._id || like) === String(currentUser._id));

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.75) {
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      } else {
        video.pause();
        setPlaying(false);
      }
    }, { threshold: [0, 0.75, 1] });

    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const togglePlayback = async () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      await videoRef.current.play();
      setPlaying(true);
    } else {
      videoRef.current.pause();
      setPlaying(false);
    }
  };

  const toggleLike = async () => {
    const previous = likes;
    setLikes(isLiked
      ? likes.filter((like) => String(like?._id || like) !== String(currentUser._id))
      : [...likes, currentUser._id]);
    try {
      const { data } = await API.put(`/posts/${reel._id}/like`);
      if (Array.isArray(data)) setLikes(data);
    } catch (error) {
      setLikes(previous);
      setNotice(error.response?.data?.message || 'Could not update like.');
    }
  };

  const toggleSave = async () => {
    const previous = isSaved;
    setIsSaved(!previous);
    try {
      const { data } = await API.put(`/posts/${reel._id}/save`);
      setIsSaved(data.saved);
      setPostSaved(reel._id, data.saved);
      setNotice(data.saved ? 'Saved to your profile.' : 'Removed from saved posts.');
    } catch (error) {
      setIsSaved(previous);
      setNotice(error.response?.data?.message || 'Could not update saved posts.');
    }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const text = commentInput.trim();
    if (!text) return;
    const previous = comments;
    setComments((items) => [...items, {
      _id: `pending-${Date.now()}`,
      text,
      user: { username: currentUser.username || 'you' },
    }]);
    setCommentInput('');
    try {
      const { data } = await API.post(`/posts/${reel._id}/comment`, { text });
      if (Array.isArray(data)) setComments(data);
    } catch (error) {
      setComments(previous);
      setCommentInput(text);
      setNotice(error.response?.data?.message || 'Could not post comment.');
    }
  };

  return (
    <article className="reel-item">
      <video
        ref={videoRef}
        src={resolveMediaUrl(reel.videoUrl || reel.mediaUrl || reel.imageUrl)}
        poster={resolveMediaUrl(reel.thumbnailUrl)}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        controls={false}
        onClick={togglePlayback}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="reel-item__video"
      />
      <div className="reel-item__caption">
        <div className="reel-item__creator">
          <Link to={`/users/${reel.user?._id}`} className="reel-item__creator-link">
            <Avatar src={reel.user?.profilePic} name={reel.user?.username || reel.username} className="reel-item__avatar" />
            <span className="reel-item__username">{reel.user?.username || reel.username || 'Creator'}</span>
          </Link>
          {reel.isDemo && <span className="reel-item__sample">Sample</span>}
          {reel.user?._id === currentUser._id && !reel.isDemo && (
            <button type="button" className="reel-item__edit-caption" onClick={() => setIsEditingCaption(true)}>
              <Pencil size={13} /> Edit caption
            </button>
          )}
        </div>
        {caption && <p className="reel-item__text">{caption}</p>}
      </div>
      <div className="reel-item__controls">
        <button type="button" onClick={toggleLike} aria-label={isLiked ? 'Unlike reel' : 'Like reel'} className={`reel-item__control ${isLiked ? 'reel-item__control--liked' : ''}`}>
          <Heart size={21} />
          <span>{likes.length}</span>
        </button>
        <button type="button" onClick={() => setIsCommentsOpen(true)} aria-label="View reel comments" className="reel-item__control">
          <MessageCircle size={21} />
          <span>{comments.length}</span>
        </button>
        <button type="button" onClick={() => setShareDialogOpen(true)} aria-label="Share reel" className="reel-item__control">
          <Send size={20} />
        </button>
        <button type="button" onClick={toggleSave} aria-label={isSaved ? 'Remove reel from saved' : 'Save reel'} className={`reel-item__control ${isSaved ? 'reel-item__control--saved' : ''}`}>
          <Bookmark size={20} />
        </button>
        {reel.user?._id !== currentUser._id && (
          <button type="button" onClick={() => setReportTarget({ type: 'post', id: reel._id })} aria-label="Report reel" className="reel-item__control">
            <Flag size={18} />
          </button>
        )}
        <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? 'Unmute reel' : 'Mute reel'} className="reel-item__control">
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <button type="button" onClick={togglePlayback} aria-label={playing ? 'Pause reel' : 'Play reel'} className="reel-item__control">
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>
      {notice && <p className="reel-item__notice" role="status">{notice}</p>}
      {isCommentsOpen && (
        <div className="reel-comments-overlay" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setIsCommentsOpen(false);
        }}>
          <section className="reel-comments" role="dialog" aria-modal="true" aria-label="Reel comments">
            <header className="reel-comments__header">
              <h2>Comments</h2>
              <button type="button" aria-label="Close comments" onClick={() => setIsCommentsOpen(false)}><X size={20} /></button>
            </header>
            <div className="reel-comments__list">
              {comments.length === 0 ? <p className="reel-comments__empty">No comments yet. Start the conversation.</p> : comments.map((comment) => (
                <div key={comment._id} className="reel-comments__item">
                  <p><strong>@{comment.user?.username || 'user'}</strong> {comment.text}</p>
                  {comment._id && comment.user?._id !== currentUser._id && (
                    <button
                      type="button"
                      aria-label="Report comment"
                      onClick={() => setReportTarget({ type: 'comment', id: comment._id, postId: reel._id })}
                    >
                      <Flag size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={submitComment} className="reel-comments__form">
              <input value={commentInput} onChange={(event) => setCommentInput(event.target.value)} placeholder="Add a comment…" aria-label="Add a comment" />
              <button type="submit" disabled={!commentInput.trim()}>Post</button>
            </form>
          </section>
        </div>
      )}
      <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
      {isEditingCaption && (
        <EditCaptionDialog
          post={{ ...reel, caption }}
          onClose={() => setIsEditingCaption(false)}
          onSaved={(updatedCaption) => {
            setCaption(updatedCaption);
            setNotice('Caption updated.');
          }}
        />
      )}
      {shareDialogOpen && (
        <ShareToFriendsDialog
          post={reel}
          mediaLabel="reel"
          onClose={() => setShareDialogOpen(false)}
          onShared={setNotice}
        />
      )}
    </article>
  );
}

export default function Reels() {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    API.get('/posts')
      .then(({ data }) => {
        const videoPosts = data
          .filter((post) => post.mediaType === 'video' || post.videoUrl)
          .map((post) => ({ ...post, videoUrl: post.videoUrl || post.mediaUrl || post.imageUrl }));
        setReels(videoPosts);
      })
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Could not load Pills.');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="reels-page">
      <Sidebar />
      <main aria-label="Pills" className="reels-page__main">
        {loading && <p className="reels-page__state">Loading Pills...</p>}
        {!loading && error && <p role="alert" className="reels-page__state reels-page__state--error">{error}</p>}
        {!loading && !error && reels.length === 0 && <p className="reels-page__state">No video Pills yet.</p>}
        {!loading && !error && reels.map((reel) => <section key={reel._id || reel.id} className="reels-page__section"><ReelItem reel={reel} /></section>)}
      </main>
      <BottomNav />
    </div>
  );
}