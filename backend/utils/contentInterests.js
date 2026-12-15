const topicKeywords = {
  art: ['art', 'drawing', 'painting', 'design', 'illustration'],
  comedy: ['comedy', 'funny', 'humor', 'joke', 'meme'],
  fashion: ['fashion', 'style', 'outfit', 'clothes', 'beauty', 'makeup'],
  fitness: ['fitness', 'gym', 'workout', 'yoga', 'exercise'],
  food: ['food', 'recipe', 'cooking', 'restaurant', 'baking'],
  music: ['music', 'song', 'singing', 'concert', 'band'],
  nature: ['nature', 'wildlife', 'plants', 'flower', 'garden', 'landscape'],
  pets: ['pet', 'dog', 'cat', 'puppy', 'kitten'],
  photography: ['photography', 'photo', 'camera', 'portrait'],
  sports: ['sports', 'cricket', 'football', 'basketball', 'tennis'],
  technology: ['technology', 'tech', 'coding', 'software', 'gadget', 'ai'],
  travel: ['travel', 'trip', 'tourism', 'vacation', 'adventure', 'hiking'],
};

const hasKeyword = (text, keyword) => (
  new RegExp(`(^|[^a-z0-9])${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i')
    .test(text)
);

export const getContentFeatures = (post) => {
  const caption = String(post.caption || '').slice(0, 2200).toLowerCase();
  const features = [];

  Object.entries(topicKeywords).forEach(([topic, keywords]) => {
    if (keywords.some((keyword) => hasKeyword(caption, keyword))) {
      features.push(`topic_${topic}`);
    }
  });

  const mediaType = post.mediaType || (post.videoUrl ? 'video' : 'image');
  if (['image', 'video', 'gif'].includes(mediaType)) {
    features.push(`format_${mediaType}`);
  }
  return features;
};

const getInterestValue = (interestProfile, feature) => {
  if (interestProfile instanceof Map) return Number(interestProfile.get(feature) || 0);
  return Number(interestProfile?.[feature] || 0);
};

export const getContentInterestScore = (post, interestProfile) => {
  const features = getContentFeatures(post);
  if (!features.length) return 0;

  const interestTotal = features.reduce(
    (total, feature) => total + getInterestValue(interestProfile, feature),
    0
  );
  return Math.min(1, interestTotal / (features.length * 5));
};
