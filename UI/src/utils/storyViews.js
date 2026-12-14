export const STORY_VIEWED_EVENT = 'chalchitra:story-viewed';

const storageKey = (userId) => `chalchitra:viewed-stories:${userId}`;

export const getViewedStoryIds = (userId) => {
  if (!userId || typeof localStorage === 'undefined') return new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) || '[]');
    return new Set(Array.isArray(stored) ? stored.map(String) : []);
  } catch {
    return new Set();
  }
};

export const markStoryViewed = (userId, storyId) => {
  const viewedIds = getViewedStoryIds(userId);
  if (!userId || !storyId || viewedIds.has(String(storyId))) return viewedIds;

  viewedIds.add(String(storyId));
  const recentViewedIds = [...viewedIds].slice(-500);
  const updatedIds = new Set(recentViewedIds);
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(recentViewedIds));
  } catch {
    // Keep the in-memory state for this session if storage is unavailable.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORY_VIEWED_EVENT, { detail: { userId: String(userId) } }));
  }
  return updatedIds;
};
