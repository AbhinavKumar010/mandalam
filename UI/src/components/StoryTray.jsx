import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import './StoryTray.css';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Heart,
  MessageCircle,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
  Send,
} from 'lucide-react';
import API from '../api/axios';
import { resolveMediaUrl } from '../api/mediaUrl';
import Avatar from './Avatar';
import StoryAudienceDialog from './StoryAudienceDialog';
import StoryComposer from './StoryComposer';
import StoryMusicPlayer from './StoryMusicPlayer';
import { getViewedStoryIds, markStoryViewed } from '../utils/storyViews';

const STORY_DURATION_MS = 5000;
const MAX_STORY_ZOOM = 4;

const StoryTray = forwardRef(function StoryTray({ onStoriesChange, showTray = true }, ref) {
  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const [stories, setStories] = useState([]);
  const [selectedStories, setSelectedStories] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [editingFile, setEditingFile] = useState(null);
  const [editingStory, setEditingStory] = useState(null);
  const [audienceStory, setAudienceStory] = useState(null);
  const [storyActionsOpen, setStoryActionsOpen] = useState(false);
  const [storyActionBusy, setStoryActionBusy] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(STORY_DURATION_MS);
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 });
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [storyLikeBusy, setStoryLikeBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [error, setError] = useState('');
  const [viewedStoryIds, setViewedStoryIds] = useState(() => getViewedStoryIds(currentUser?._id));
  const fileInputRef = useRef(null);
  const frameRef = useRef(null);
  const imageRef = useRef(null);
  const timerStartedAtRef = useRef(null);
  const zoomGestureRef = useRef(null);
  const holdPointersRef = useRef(new Set());
  const resumeAfterHoldRef = useRef(false);
  const resumeAfterGestureRef = useRef(false);
  const resumeAfterCommentsRef = useRef(false);
  const resumeAfterEditRef = useRef(false);

  useEffect(() => {
    const hasToken = localStorage.getItem('token') || currentUser?.token;

    // Do not call protected endpoints without credentials
    if (!hasToken) return;

    API.get('/stories')
      .then(({ data }) => {
        setStories(data);
        onStoriesChange?.(data);
      })
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'Stories could not be loaded.');
      });
  }, [currentUser?.token, onStoriesChange]);

  const storyGroups = useMemo(() => {
    const groups = new Map();
    stories.forEach((story) => {
      const userId = story.user?._id;
      if (!userId) return;
      if (!groups.has(userId)) groups.set(userId, { user: story.user, items: [] });
      groups.get(userId).items.push(story);
    });
    return [...groups.values()];
  }, [stories]);

  const ownStories = storyGroups.find((group) => group.user?._id === currentUser?._id)?.items || [];
  const otherStories = storyGroups.filter((group) => group.user?._id !== currentUser?._id);
  const activeStory = selectedStories?.[selectedIndex];
  const activeStoryId = activeStory?._id;
  const isStoryLiked = activeStory?.likes?.some((like) =>
    String(like?._id || like) === String(currentUser?._id)
  ) || false;

  const markAsViewed = useCallback((story) => {
    if (!story?._id) return;
    setViewedStoryIds(markStoryViewed(currentUser?._id, story._id));
  }, [currentUser?._id]);

  const openStories = useCallback((items, startIndex = 0) => {
    setSelectedStories(items);
    setSelectedIndex(startIndex);
    setStoryActionsOpen(false);
    setIsPaused(false);
    setRemainingMs(STORY_DURATION_MS);
    setZoom({ scale: 1, x: 0, y: 0 });
    setCommentsOpen(false);
    setCommentText('');
    holdPointersRef.current.clear();
    resumeAfterHoldRef.current = false;
    resumeAfterGestureRef.current = false;
    resumeAfterCommentsRef.current = false;
  }, []);

  useImperativeHandle(ref, () => ({
    openUserStory(userId) {
      const group = storyGroups.find((item) => String(item.user?._id) === String(userId));
      const activeItems = group?.items.filter((story) => new Date(story.expiresAt).getTime() > Date.now());
      if (activeItems?.length) openStories(activeItems);
    },
  }), [openStories, storyGroups]);

  const advanceStory = useCallback((direction) => {
    markAsViewed(selectedStories?.[selectedIndex]);
    const nextIndex = selectedIndex + direction;
    if (!selectedStories || nextIndex < 0) return;
    setIsPaused(false);
    setRemainingMs(STORY_DURATION_MS);
    setZoom({ scale: 1, x: 0, y: 0 });
    setStoryActionsOpen(false);
    setCommentsOpen(false);
    setCommentText('');
    holdPointersRef.current.clear();
    resumeAfterHoldRef.current = false;
    resumeAfterGestureRef.current = false;
    resumeAfterCommentsRef.current = false;
    if (nextIndex >= selectedStories.length) {
      setSelectedStories(null);
      return;
    }
    markAsViewed(selectedStories[nextIndex]);
    setSelectedIndex(nextIndex);
  }, [markAsViewed, selectedIndex, selectedStories]);

  const pauseStory = useCallback(() => {
    if (isPaused) return;
    if (timerStartedAtRef.current !== null) {
      const elapsed = Date.now() - timerStartedAtRef.current;
      setRemainingMs((remaining) => Math.max(0, remaining - elapsed));
      timerStartedAtRef.current = null;
    }
    setIsPaused(true);
  }, [isPaused]);

  const resumeStory = useCallback(() => {
    setIsPaused(false);
  }, []);

  const handleStoryPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!holdPointersRef.current.size) {
      resumeAfterHoldRef.current = !isPaused;
      pauseStory();
    }
    holdPointersRef.current.add(event.pointerId);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleStoryPointerEnd = (event) => {
    holdPointersRef.current.delete(event.pointerId);
    if (holdPointersRef.current.size) return;
    if (resumeAfterHoldRef.current) resumeStory();
    resumeAfterHoldRef.current = false;
  };

  const toggleComments = () => {
    if (commentsOpen) {
      setCommentsOpen(false);
      if (resumeAfterCommentsRef.current) resumeStory();
      resumeAfterCommentsRef.current = false;
      return;
    }

    resumeAfterCommentsRef.current = !isPaused;
    pauseStory();
    setCommentsOpen(true);
  };

  const submitStoryComment = async (event) => {
    event.preventDefault();
    const text = commentText.trim();
    if (!text || commentSubmitting || !activeStory) return;

    setCommentSubmitting(true);
    setError('');
    try {
      const { data: comment } = await API.post(`/stories/${activeStory._id}/comments`, { text });
      const updatedStory = {
        ...activeStory,
        comments: [...(activeStory.comments || []), comment],
      };
      const updatedStories = stories.map((story) =>
        story._id === updatedStory._id ? updatedStory : story
      );
      setStories(updatedStories);
      setSelectedStories((items) => items?.map((story) =>
        story._id === updatedStory._id ? updatedStory : story
      ) || null);
      onStoriesChange?.(updatedStories);
      setCommentText('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not post your comment.');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const toggleStoryLike = async () => {
    if (!activeStory || storyLikeBusy) return;
    setStoryLikeBusy(true);
    setError('');
    try {
      const { data } = await API.put(`/stories/${activeStory._id}/like`);
      const updatedStory = { ...activeStory, likes: data.likes };
      const updatedStories = stories.map((story) =>
        story._id === updatedStory._id ? updatedStory : story
      );
      setStories(updatedStories);
      setSelectedStories((items) => items?.map((story) =>
        story._id === updatedStory._id ? updatedStory : story
      ) || null);
      onStoriesChange?.(updatedStories);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update your story like.');
    } finally {
      setStoryLikeBusy(false);
    }
  };

  const setZoomLevel = (scale, x = zoom.x, y = zoom.y) => {
    const boundedScale = Math.max(1, Math.min(MAX_STORY_ZOOM, scale));
    const image = imageRef.current;
    const frame = frameRef.current;
    const maxX = image && frame ? Math.max(0, (image.clientWidth * boundedScale - frame.clientWidth) / 2) : 0;
    const maxY = image && frame ? Math.max(0, (image.clientHeight * boundedScale - frame.clientHeight) / 2) : 0;
    setZoom({
      scale: boundedScale,
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    });
  };

  const touchDistance = (touches) => Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY
  );

  const handleImageTouchStart = (event) => {
    if (event.touches.length === 2) {
      event.preventDefault();
      zoomGestureRef.current = {
        mode: 'pinch',
        distance: touchDistance(event.touches),
        scale: zoom.scale,
      };
      resumeAfterGestureRef.current = !isPaused;
      pauseStory();
    } else if (event.touches.length === 1 && zoom.scale > 1) {
      zoomGestureRef.current = {
        mode: 'pan',
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
        offsetX: zoom.x,
        offsetY: zoom.y,
      };
      resumeAfterGestureRef.current = !isPaused;
      pauseStory();
    }
  };

  const handleImageTouchMove = (event) => {
    const gesture = zoomGestureRef.current;
    if (!gesture) return;
    event.preventDefault();
    if (gesture.mode === 'pinch' && event.touches.length === 2) {
      setZoomLevel(gesture.scale * touchDistance(event.touches) / gesture.distance, zoom.x, zoom.y);
    } else if (gesture.mode === 'pan' && event.touches.length === 1) {
      setZoomLevel(
        zoom.scale,
        gesture.offsetX + event.touches[0].clientX - gesture.x,
        gesture.offsetY + event.touches[0].clientY - gesture.y
      );
    }
  };

  const handleImageTouchEnd = (event) => {
    if (event.touches.length > 0) return;
    zoomGestureRef.current = null;
    if (resumeAfterGestureRef.current) resumeStory();
    resumeAfterGestureRef.current = false;
  };

  useEffect(() => {
    if (!activeStoryId || isPaused) return undefined;
    timerStartedAtRef.current = Date.now();
    const timer = setTimeout(() => {
      timerStartedAtRef.current = null;
      advanceStory(1);
    }, remainingMs);
    return () => {
      clearTimeout(timer);
      timerStartedAtRef.current = null;
    };
  }, [activeStoryId, advanceStory, isPaused, remainingMs]);

  useEffect(() => {
    if (!activeStoryId) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedStories(null);
      if (event.key === 'ArrowRight') advanceStory(1);
      if (event.key === 'ArrowLeft') advanceStory(-1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeStoryId, advanceStory]);

  const handleUpload = async (event) => {
    const images = Array.from(event.target.files || []);
    event.target.value = '';
    if (!images.length) return;
    if (images.length > 10) {
      setError('Choose up to 10 story images at a time.');
      return;
    }
    const invalidImage = images.find((image) =>
      !['image/jpeg', 'image/png', 'image/webp'].includes(image.type) ||
      image.size > 10 * 1024 * 1024
    );
    if (invalidImage) {
      setError('Choose JPG, PNG, or WebP images up to 10 MB each.');
      return;
    }
    if (images.length === 1) {
      setError('');
      setEditingFile(images[0]);
      return;
    }

    setUploading(true);
    setError('');
    const uploadedStories = [];
    const failedNames = [];

    for (let index = 0; index < images.length; index += 1) {
      const formData = new FormData();
      formData.append('image', images[index]);
      setUploadProgress(`Uploading ${index + 1} of ${images.length}…`);
      try {
        const { data } = await API.post('/stories', formData);
        uploadedStories.push(data);
      } catch {
        failedNames.push(images[index].name);
      }
    }

    if (uploadedStories.length) {
      const updatedStories = [...stories, ...uploadedStories];
      setStories(updatedStories);
      onStoriesChange?.(updatedStories);
      const updatedOwnStories = updatedStories.filter((story) => story.user?._id === currentUser?._id);
      openStories(updatedOwnStories, Math.max(0, updatedOwnStories.length - uploadedStories.length));
    }
    if (failedNames.length) {
      setError(`${uploadedStories.length} uploaded; failed: ${failedNames.join(', ')}.`);
    }
    setUploading(false);
    setUploadProgress('');
  };

  const saveEditedStory = async (image, gifUrl, musicTrack, text, storyId, gifTransform) => {
    const formData = new FormData();
    if (image) formData.append('image', image);
    formData.append('text', text);
    formData.append('gifUrl', gifUrl);
    formData.append('musicTrack', musicTrack);
    formData.append('gifX', String(gifTransform.x));
    formData.append('gifY', String(gifTransform.y));
    formData.append('gifScale', String(gifTransform.scale));
    setUploading(true);
    setUploadProgress(storyId ? 'Saving Story changes…' : 'Sharing your Story…');
    try {
      const { data } = storyId
        ? await API.patch(`/stories/${storyId}`, formData)
        : await API.post('/stories', formData);
      const updatedStories = storyId
        ? stories.map((story) => story._id === storyId ? data : story)
        : [...stories, data];
      setStories(updatedStories);
      onStoriesChange?.(updatedStories);
      if (storyId && selectedStories) {
        setSelectedStories(selectedStories.map((story) => story._id === storyId ? data : story));
      }
      const updatedOwnStories = updatedStories.filter((story) => story.user?._id === currentUser?._id);
      if (!storyId) {
        openStories(updatedOwnStories, Math.max(0, updatedOwnStories.length - 1));
      }
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
  };

  const deleteActiveStory = async () => {
    if (!activeStory || !window.confirm('Delete this story? This cannot be undone.')) return;
    setStoryActionBusy(true);
    setStoryActionsOpen(false);
    setError('');
    try {
      await API.delete(`/stories/${activeStory._id}`);
      const updatedStories = stories.filter((story) => story._id !== activeStory._id);
      const remainingSelectedStories = (selectedStories || [])
        .filter((story) => story._id !== activeStory._id);
      setStories(updatedStories);
      onStoriesChange?.(updatedStories);
      setIsPaused(false);
      setRemainingMs(STORY_DURATION_MS);
      setZoom({ scale: 1, x: 0, y: 0 });
      setCommentsOpen(false);
      setCommentText('');
      holdPointersRef.current.clear();
      resumeAfterHoldRef.current = false;
      resumeAfterGestureRef.current = false;
      resumeAfterCommentsRef.current = false;
      if (remainingSelectedStories.length) {
        setSelectedStories(remainingSelectedStories);
        setSelectedIndex(Math.min(selectedIndex, remainingSelectedStories.length - 1));
      } else {
        setSelectedStories(null);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not delete this story.');
    } finally {
      setStoryActionBusy(false);
    }
  };

  const isOwnStory = Boolean(
    currentUser?._id && activeStory?.user?._id &&
    String(activeStory.user._id) === String(currentUser._id)
  );

  const openStoryEditor = () => {
    resumeAfterEditRef.current = !isPaused;
    pauseStory();
    setStoryActionsOpen(false);
    setEditingStory(activeStory);
  };

  return (
    <>
      {showTray && (
        <section aria-label="Stories" className="story-tray">
          <div className="story-tray__list">
          <div className="story-person">
            <button
              type="button"
              onClick={() => {
                if (ownStories.length) openStories(ownStories);
                else fileInputRef.current?.click();
              }}
              className="story-person__open"
              aria-label={ownStories.length ? 'View your story' : 'Add a story'}
            >
              <span className={`story-ring ${ownStories.length ? (ownStories.some((story) => !viewedStoryIds.has(String(story._id))) ? 'story-ring--active' : 'story-ring--seen') : ''}`}>
                <Avatar
                  src={currentUser?.profilePic}
                  name={currentUser?.username}
                  className="story-avatar"
                />
              </span>
              <span className="story-person__name">Your story</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              aria-label="Add to your story"
              className="story-add"
            >
              <Plus size={12} />
            </button>
          </div>

          {otherStories.map((group) => (
            <button
              key={group.user?._id}
              type="button"
              onClick={() => openStories(group.items)}
              className="story-person__open story-person"
              aria-label={`View ${group.user?.username}'s story`}
            >
              <span className={`story-ring ${group.items.some((story) => !viewedStoryIds.has(String(story._id))) ? 'story-ring--active' : 'story-ring--seen'}`}>
                <Avatar
                  src={group.user?.profilePic}
                  name={group.user?.username}
                  className="story-avatar"
                />
              </span>
              <span className="story-person__name">
                {group.user?.username}
              </span>
            </button>
          ))}
          {uploading && <span className="story-upload-status">{uploadProgress}</span>}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleUpload}
            className="story-file-input"
          />
          {error && <p role="alert" className="story-error">{error}</p>}
        </section>
      )}

      {activeStory && (
        <div
          className={`story-viewer ${isPaused ? 'story-viewer--paused' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label={`${activeStory.user?.username || 'User'}'s story`}
        >
          <div className="story-viewer__frame" ref={frameRef}>
            <div className="story-viewer__progress">
              {selectedStories.map((story, index) => (
                <span
                  key={story._id}
                  className={`story-viewer__progress-item ${index < selectedIndex ? 'story-viewer__progress-item--seen' : ''} ${index === selectedIndex ? 'story-viewer__progress-item--active' : ''}`}
                />
              ))}
            </div>
            <div className="story-viewer__header">
              <div className="story-viewer__user">
                <Avatar
                  src={activeStory.user?.profilePic}
                  name={activeStory.user?.username}
                  className="story-viewer__user-avatar"
                />
                <span className="story-viewer__username">{activeStory.user?.username}</span>
              </div>
              <div className="story-viewer__header-actions">
                <button
                  type="button"
                  onClick={() => {
                    if (commentsOpen) resumeAfterCommentsRef.current = false;
                    if (isPaused) resumeStory();
                    else pauseStory();
                  }}
                  aria-label={isPaused ? 'Resume story' : 'Pause story'}
                  aria-pressed={isPaused}
                  className="story-viewer__action-toggle"
                >
                  {isPaused ? <Play size={19} /> : <Pause size={19} />}
                </button>
                {isOwnStory && (
                  <button
                    type="button"
                    onClick={openStoryEditor}
                    aria-label="Edit story"
                    className="story-viewer__action-toggle"
                  >
                    <Pencil size={19} />
                  </button>
                )}
                {isOwnStory && (
                  <button
                    type="button"
                    onClick={() => setStoryActionsOpen((open) => !open)}
                    aria-label="Story actions"
                    aria-expanded={storyActionsOpen}
                    className="story-viewer__action-toggle"
                    disabled={storyActionBusy}
                  >
                    <MoreVertical size={21} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedStories(null)}
                  aria-label="Close story"
                  className="story-viewer__close"
                >
                  <X size={22} />
                </button>
              </div>
            </div>
            {isOwnStory && storyActionsOpen && (
              <div className="story-viewer__actions" role="menu" aria-label="Manage your story">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setStoryActionsOpen(false);
                    setAudienceStory(activeStory);
                  }}
                >
                  <EyeOff size={16} /> Hide from…
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={deleteActiveStory}
                  disabled={storyActionBusy}
                >
                  <Trash2 size={16} /> Delete story
                </button>
              </div>
            )}
            {activeStory.musicTrack && (
              <StoryMusicPlayer key={activeStory._id} trackId={activeStory.musicTrack} />
            )}
            <img
              ref={imageRef}
              src={resolveMediaUrl(activeStory.imageUrl)}
              alt={`${activeStory.user?.username || 'User'}'s story`}
              className="story-viewer__image"
              style={{ transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})` }}
              onTouchStart={handleImageTouchStart}
              onTouchMove={handleImageTouchMove}
              onTouchEnd={handleImageTouchEnd}
              onTouchCancel={handleImageTouchEnd}
              onPointerDown={handleStoryPointerDown}
              onPointerUp={handleStoryPointerEnd}
              onPointerCancel={handleStoryPointerEnd}
              onDoubleClick={() => setZoomLevel(zoom.scale > 1 ? 1 : 2, 0, 0)}
            />
            {activeStory.text && (
              <p className="story-viewer__text">{activeStory.text}</p>
            )}
            {activeStory.gifUrl && (
              <img
                src={activeStory.gifUrl}
                alt="Story GIF"
                className="story-viewer__gif"
                style={{
                  left: `${activeStory.gifX ?? 50}%`,
                  top: `${activeStory.gifY ?? 50}%`,
                  transform: `translate(-50%, -50%) scale(${activeStory.gifScale ?? 1})`,
                }}
              />
            )}
            {commentsOpen && (
              <section className="story-viewer__comments" aria-label="Story comments">
                <div className="story-viewer__comments-list" aria-live="polite">
                  {activeStory.comments?.length ? activeStory.comments.map((comment) => (
                    <p key={comment._id} className="story-viewer__comment">
                      <strong>@{comment.user?.username || 'user'}</strong>
                      <span>{comment.text}</span>
                    </p>
                  )) : (
                    <p className="story-viewer__comments-empty">No comments yet. Start the conversation.</p>
                  )}
                </div>
              </section>
            )}
            <button
              type="button"
              onClick={() => advanceStory(-1)}
              aria-label="Previous story"
              disabled={selectedIndex === 0}
              className="story-viewer__nav story-viewer__nav--previous"
            >
              <ChevronLeft size={28} />
            </button>
            <button
              type="button"
              onClick={() => advanceStory(1)}
              aria-label="Next story"
              className="story-viewer__nav story-viewer__nav--next"
            >
              <ChevronRight size={28} />
            </button>
            <form className="story-viewer__comment-bar" onSubmit={submitStoryComment}>
              <button
                type="button"
                onClick={toggleStoryLike}
                aria-label={isStoryLiked ? 'Unlike story' : 'Like story'}
                aria-pressed={isStoryLiked}
                className={`story-viewer__like ${isStoryLiked ? 'story-viewer__like--active' : ''}`}
                disabled={storyLikeBusy}
              >
                <Heart size={20} fill={isStoryLiked ? 'currentColor' : 'none'} />
                <span>{activeStory.likes?.length || 0}</span>
              </button>
              <button
                type="button"
                onClick={toggleComments}
                aria-label={commentsOpen ? 'Close story comments' : 'Open story comments'}
                aria-expanded={commentsOpen}
                className="story-viewer__comment-toggle"
              >
                <MessageCircle size={19} />
                <span>{activeStory.comments?.length || 0}</span>
              </button>
              <input
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                onFocus={() => {
                  if (!isPaused) {
                    resumeAfterCommentsRef.current = true;
                    pauseStory();
                  }
                }}
                onBlur={() => {
                  if (!commentsOpen && resumeAfterCommentsRef.current) {
                    resumeStory();
                    resumeAfterCommentsRef.current = false;
                  }
                }}
                maxLength={1000}
                placeholder="Add a comment…"
                aria-label="Add a comment to this story"
              />
              <button
                type="submit"
                aria-label="Send comment"
                disabled={!commentText.trim() || commentSubmitting}
              >
                <Send size={17} />
              </button>
            </form>
          </div>
          {error && <p role="alert" className="story-viewer__error">{error}</p>}
        </div>
      )}
      {(editingFile || editingStory) && (
        <StoryComposer
          file={editingFile}
          story={editingStory}
          onSave={saveEditedStory}
          onClose={() => {
            setEditingFile(null);
            setEditingStory(null);
            if (resumeAfterEditRef.current) resumeStory();
            resumeAfterEditRef.current = false;
          }}
        />
      )}
      {audienceStory && (
        <StoryAudienceDialog
          story={audienceStory}
          onClose={() => setAudienceStory(null)}
        />
      )}
    </>
  );
});

export default StoryTray;