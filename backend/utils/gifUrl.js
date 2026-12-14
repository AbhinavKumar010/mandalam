export const isValidGiphyUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      (url.hostname === 'giphy.com' || url.hostname.endsWith('.giphy.com'));
  } catch {
    return false;
  }
};
