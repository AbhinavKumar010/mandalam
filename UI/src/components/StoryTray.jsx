import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import './StoryTray.css';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import API from '../api/axios';
import { resolveMediaUrl } from '../api/mediaUrl';
import Avatar from './Avatar';
import StoryComposer from './StoryComposer';
import StoryMusicPlayer from './StoryMusicPlayer';
import { getViewedStoryIds, markStoryViewed } from '../utils/storyViews';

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
  const [uploadProgress, setUploadProgress] = useState('');
  const [error, setError] = useState('');
  const [viewedStoryIds, setViewedStoryIds] = useState(() => getViewedStoryIds(currentUser?._id));
  const fileInputRef = useRef(null);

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

  const markAsViewed = useCallback((story) => {
    if (!story?._id) return;
    setViewedStoryIds(markStoryViewed(currentUser?._id, story._id));
  }, [currentUser?._id]);

  const openStories = useCallback((items, startIndex = 0) => {
    setSelectedStories(items);
    setSelectedIndex(startIndex);
  }, [markAsViewed]);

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
    if (nextIndex >= selectedStories.length) {
      setSelectedStories(null);
      return;
    }
    markAsViewed(selectedStories[nextIndex]);
    setSelectedIndex(nextIndex);
  }, [markAsViewed, selectedIndex, selectedStories]);

  useEffect(() => {
    if (!activeStoryId) return undefined;
    const timer = setTimeout(() => advanceStory(1), 5000);
    return () => clearTimeout(timer);
  }, [activeStoryId, advanceStory]);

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

  const saveEditedStory = async (image, gifUrl, musicTrack) => {
    const formData = new FormData();
    formData.append('image', image);
    if (gifUrl) formData.append('gifUrl', gifUrl);
    if (musicTrack) formData.append('musicTrack', musicTrack);
    setUploading(true);
    setUploadProgress('Sharing your Story…');
    try {
      const { data } = await API.post('/stories', formData);
      const updatedStories = [...stories, data];
      setStories(updatedStories);
      onStoriesChange?.(updatedStories);
      const updatedOwnStories = updatedStories.filter((story) => story.user?._id === currentUser?._id);
      openStories(updatedOwnStories, Math.max(0, updatedOwnStories.length - 1));
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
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
          className="story-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeStory.user?.username || 'User'}'s story`}
        >
          <div className="story-viewer__frame">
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
              <button
                type="button"
                onClick={() => setSelectedStories(null)}
                aria-label="Close story"
                className="story-viewer__close"
              >
                <X size={22} />
              </button>
            </div>
            {activeStory.musicTrack && (
              <StoryMusicPlayer key={activeStory._id} trackId={activeStory.musicTrack} />
            )}
            <img
              src={resolveMediaUrl(activeStory.imageUrl)}
              alt={`${activeStory.user?.username || 'User'}'s story`}
              className="story-viewer__image"
            />
            {activeStory.gifUrl && (
              <img src={activeStory.gifUrl} alt="Story GIF" className="story-viewer__gif" />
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
          </div>
        </div>
      )}
      {editingFile && (
        <StoryComposer
          file={editingFile}
          onSave={saveEditedStory}
          onClose={() => setEditingFile(null)}
        />
      )}
    </>
  );
});

export default StoryTray;