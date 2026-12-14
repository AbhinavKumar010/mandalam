const STORAGE_KEY = 'savedPostIds';

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    return {};
  }
};

export const getSavedPostIds = () => {
  try {
    const user = getStoredUser();
    if (Array.isArray(user.savedPosts)) return [...new Set(user.savedPosts.map(String))];
    const savedIds = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(savedIds) ? savedIds.map(String) : [];
  } catch {
    return [];
  }
};

export const isPostSaved = (postId) => getSavedPostIds().includes(String(postId));

export const setPostSaved = (postId, isSaved) => {
  const savedIds = new Set(getSavedPostIds());
  if (isSaved) savedIds.add(String(postId));
  else savedIds.delete(String(postId));
  const nextIds = [...savedIds];

  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextIds));
  const user = getStoredUser();
  user.savedPosts = nextIds;
  localStorage.setItem('user', JSON.stringify(user));
  window.dispatchEvent(new CustomEvent('saved-posts-changed', { detail: nextIds }));
  return isSaved;
};

export const toggleSavedPost = (postId) => {
  return setPostSaved(postId, !isPostSaved(postId));
};