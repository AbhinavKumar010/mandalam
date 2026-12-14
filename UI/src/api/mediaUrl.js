import { API_BASE_URL } from './axios';

export const resolveMediaUrl = (source) => {
  if (!source || import.meta.env.PROD) return source;

  try {
    const mediaUrl = new URL(source, API_BASE_URL);
    if (!mediaUrl.pathname.startsWith('/uploads/')) return source;

    const apiOrigin = new URL(API_BASE_URL).origin;
    return `${apiOrigin}${mediaUrl.pathname}${mediaUrl.search}${mediaUrl.hash}`;
  } catch {
    return source;
  }
};
