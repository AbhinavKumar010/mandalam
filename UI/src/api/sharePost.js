export const sharePost = async (post) => {
  const url = new URL(`/?post=${encodeURIComponent(post._id)}`, window.location.origin).toString();
  if (navigator.share) {
    await navigator.share({
      title: `${post.user?.username || 'Chalchitra'} on Chalchitra`,
      text: post.caption || 'Take a look at this post.',
      url,
    });
    return 'shared';
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
    return 'copied';
  }
  window.prompt('Copy this post link:', url);
  return 'prompted';
};
