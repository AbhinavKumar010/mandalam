import React, { useState, useRef } from 'react';
import './PostCard.css';
import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, Smile, X, Flag, Pencil } from 'lucide-react';
import API from '../api/axios';
import { resolveMediaUrl } from '../api/mediaUrl';
import { isPostSaved, setPostSaved } from '../api/savedPosts';
import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import ReportDialog from './ReportDialog';
import ShareToFriendsDialog from './ShareToFriendsDialog';
import EditCaptionDialog from './EditCaptionDialog';

export default function PostCard({ post, currentUserId }) {
  const mediaUrl = resolveMediaUrl(post.mediaUrl || post.videoUrl || post.imageUrl);
  const isVideoPost = post.mediaType === 'video' || Boolean(post.videoUrl);
  const [likes, setLikes] = useState(post.likes || []);
  const [comments, setComments] = useState(post.comments || []);
  const [commentInput, setCommentInput] = useState('');
  const [showHeartOverlay, setShowHeartOverlay] = useState(false);
  const [isSaved, setIsSaved] = useState(() => isPostSaved(post._id));
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [reportTarget, setReportTarget] = useState(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [caption, setCaption] = useState(post.caption || '');
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const lastTapRef = useRef(0);

  // Safe user comparison whether likes array contains string IDs or populated objects
  const isLiked = likes.some(
    (id) => (id?._id || id)?.toString() === currentUserId?.toString()
  );

  // Optimistic Like / Unlike Handler
  const toggleLike = async () => {
    const previousLikes = [...likes];
    const nextLikes = isLiked
      ? likes.filter((id) => (id?._id || id)?.toString() !== currentUserId?.toString())
      : [...likes, currentUserId];

    setLikes(nextLikes);

    try {
      const { data } = await API.put(`/posts/${post._id}/like`);
      if (Array.isArray(data)) setLikes(data);
    } catch (error) {
      setLikes(previousLikes);
      setActionNotice(error.response?.data?.message || 'Could not update like.');
    }
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (!isLiked) {
        toggleLike();
      }
      setShowHeartOverlay(true);
      setTimeout(() => setShowHeartOverlay(false), 900);
    }
    lastTapRef.current = now;
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!commentInput.trim()) return;

    const previousComments = comments;
    const newCommentPayload = { text: commentInput.trim() };
    const optimisticComment = {
      _id: Date.now().toString(),
      text: commentInput.trim(),
      user: {
        username: JSON.parse(localStorage.getItem('user') || '{}')?.username || 'you',
      },
    };

    setComments((prev) => [...prev, optimisticComment]);
    setCommentInput('');

    try {
      const { data } = await API.post(`/posts/${post._id}/comment`, newCommentPayload);
      if (Array.isArray(data)) setComments(data);
    } catch (err) {
      setComments(previousComments);
      setCommentInput(newCommentPayload.text);
      setActionNotice(err.response?.data?.message || 'Could not post comment.');
    }
  };

  const handleSave = async () => {
    if (isSaving) return;
    const previous = isSaved;
    setIsSaving(true);
    setIsSaved(!previous);
    setActionNotice('');
    try {
      const { data } = await API.put(`/posts/${post._id}/save`);
      setIsSaved(data.saved);
      setPostSaved(post._id, data.saved);
      setActionNotice(data.saved ? 'Saved to your profile.' : 'Removed from saved posts.');
    } catch (error) {
      setIsSaved(previous);
      setActionNotice(error.response?.data?.message || 'Could not update saved posts.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <article id={`post-${post._id}`} className="post-card">
        {/* Post Header */}
        <div className="post-card__header">
          <Link to={`/users/${post.user?._id}`} className="post-card__identity">
            <div className="post-card__avatar-ring">
              <Avatar
                src={post.user?.profilePic}
                name={post.user?.username}
                className="post-card__avatar"
              />
            </div>
            <span className="post-card__username">
              {post.user?.username || 'Unknown creator'}
            </span>
          </Link>
          <button
            type="button"
            className="post-card__more"
            aria-label="More post actions"
            aria-expanded={showActionsMenu}
            onClick={() => setShowActionsMenu((open) => !open)}
          >
            <MoreHorizontal size={18} />
          </button>
          {showActionsMenu && (
            <div className="post-card__more-menu">
              {post.user?._id !== currentUserId && (
                <>
                  <button type="button" onClick={() => {
                    setReportTarget({ type: 'post', id: post._id });
                    setShowActionsMenu(false);
                  }}>Report post</button>
                  <button type="button" onClick={() => {
                    setReportTarget({ type: 'profile', id: post.user._id });
                    setShowActionsMenu(false);
                  }}>Report profile</button>
                </>
              )}
              {post.user?._id === currentUserId && (
                <>
                  <button type="button" onClick={() => {
                    setIsEditingCaption(true);
                    setShowActionsMenu(false);
                  }}>
                    <Pencil size={14} /> Edit caption
                  </button>
                  <span>Your post</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Media Frame with Double-Tap Trigger */}
        <div
          onClick={handleDoubleTap}
          className="post-card__media"
        >
          {isVideoPost ? (
            <video
              src={mediaUrl}
              aria-label={caption || 'Post video'}
              controls
              playsInline
              preload="metadata"
              onClick={(event) => event.stopPropagation()}
              className="post-card__media-asset"
            />
          ) : (
            <img
              src={mediaUrl}
              alt={caption || 'Post image'}
              className="post-card__media-asset post-card__image"
              loading="lazy"
            />
          )}

          {showHeartOverlay && (
            <div className="post-card__heart-overlay">
              <Heart size={96} />
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="post-card__body">
          <div className="post-card__actions">
            <div className="post-card__action-group">
              <button
                type="button"
                onClick={toggleLike}
                className={`post-card__icon-button ${isLiked ? 'post-card__icon-button--liked' : ''}`}
                aria-label={isLiked ? 'Unlike post' : 'Like post'}
              >
                <Heart
                  size={24}
                />
              </button>
              <button
                type="button"
                onClick={() => setShowCommentsModal(true)}
                className="post-card__icon-button"
                aria-label="Open comments"
              >
                <MessageCircle size={24} />
              </button>
              <button type="button" onClick={() => setShareDialogOpen(true)} className="post-card__icon-button" aria-label="Share post">
                <Send size={24} />
              </button>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={`post-card__icon-button ${isSaved ? 'post-card__icon-button--saved' : ''}`}
              aria-label={isSaved ? 'Remove saved post' : 'Save post'}
              title={isSaved ? 'Remove saved post' : 'Save post'}
            >
              <Bookmark size={24} />
            </button>
          </div>

          {/* Likes */}
          <p className="post-card__likes">
            {likes.length.toLocaleString()} {likes.length === 1 ? 'like' : 'likes'}
          </p>

          {/* Caption */}
          {caption && (
            <p className="post-card__caption">
              <span className="post-card__caption-user">{post.user?.username}</span>
              {caption}
            </p>
          )}

          {/* Comments Preview */}
          {comments.length > 0 && (
            <div className="post-card__comments-preview">
              {comments.length > 2 && (
                <button
                  onClick={() => setShowCommentsModal(true)}
                  className="post-card__view-comments"
                >
                  View all {comments.length} comments
                </button>
              )}
              {comments.slice(-2).map((c, i) => (
                <p key={c._id || i} className="post-card__comment-preview">
                  <span className="post-card__comment-user">{c.user?.username || 'user'}</span>
                  {c.text}
                </p>
              ))}
            </div>
          )}

          {/* Quick Comment Input */}
          <form
            onSubmit={handleCommentSubmit}
            className="post-card__comment-form"
          >
            <Smile size={18} />
            <input
              type="text"
              placeholder="Add a comment..."
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              className="post-card__comment-input"
            />
            {commentInput.trim() && (
              <button
                type="submit"
                className="post-card__comment-submit"
              >
                Post
              </button>
            )}
          </form>
        </div>
      </article>

      {/* Full Comments Modal */}
      {showCommentsModal && (
        <div className="comments-overlay">
          <div className="comments-dialog">
            <div className="comments-dialog__header">
              <h3 className="comments-dialog__title">Comments</h3>
              <button
                onClick={() => setShowCommentsModal(false)}
                className="comments-dialog__close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="comments-dialog__list">
              {comments.length === 0 ? (
                <p className="comments-dialog__empty">No comments yet. Start the conversation!</p>
              ) : (
                comments.map((c, i) => (
                  <div key={c._id || i} className="comments-dialog__item">
                    <div className="comments-dialog__initial">
                      {(c.user?.username || 'U')[0]}
                    </div>
                    <div>
                      <span className="post-card__comment-user">{c.user?.username || 'user'}</span>
                      <span className="comments-dialog__text">{c.text}</span>
                    </div>
                    {c._id && c.user?._id !== currentUserId && (
                      <button
                        type="button"
                        aria-label="Report comment"
                        className="comments-dialog__report"
                        onClick={() => setReportTarget({
                          type: 'comment',
                          id: c._id,
                          postId: post._id,
                        })}
                      >
                        <Flag size={14} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleCommentSubmit}
              className="comments-dialog__form"
            >
              <input
                type="text"
                placeholder="Add a comment..."
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                className="comments-dialog__input"
              />
              <button
                type="submit"
                disabled={!commentInput.trim()}
                className="post-card__comment-submit"
              >
                Post
              </button>
            </form>
          </div>
        </div>
      )}
      {actionNotice && (
        <p className="post-card__notice" role="status">{actionNotice}</p>
      )}
      {isEditingCaption && (
        <EditCaptionDialog
          post={{ ...post, caption }}
          onClose={() => setIsEditingCaption(false)}
          onSaved={(updatedCaption) => {
            setCaption(updatedCaption);
            setActionNotice('Caption updated.');
          }}
        />
      )}
      <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
      {shareDialogOpen && (
        <ShareToFriendsDialog
          post={post}
          mediaLabel={isVideoPost ? 'reel' : 'post'}
          onClose={() => setShareDialogOpen(false)}
          onShared={setActionNotice}
        />
      )}
    </>
  );
}