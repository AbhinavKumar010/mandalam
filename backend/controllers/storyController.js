import Story, { STORY_TTL_MS } from '../models/Story.js';
import User from '../models/User.js';
import { isValidGiphyUrl } from '../utils/gifUrl.js';

const uploadedImageUrl = (req) => req.file.path.startsWith('http')
  ? req.file.path
  : `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;

export const getActiveStories = async (req, res) => {
  try {
    const now = new Date();
    const visibleUsers = await User.find({
      $and: [
        { _id: { $nin: [req.user._id, ...(req.user.blockedUsers || [])] } },
        { isSuspended: { $ne: true } },
        { isDeactivated: { $ne: true } },
        { blockedUsers: { $nin: [req.user._id] } },
        { $or: [{ isPrivate: { $ne: true } }, { followers: req.user._id }] },
      ],
    }).distinct('_id');
    visibleUsers.push(req.user._id);
    const stories = await Story.find({
      createdAt: { $gt: new Date(now.getTime() - STORY_TTL_MS) },
      expiresAt: { $gt: now },
      user: { $in: visibleUsers },
    })
      .populate('user', 'username profilePic')
      .sort({ createdAt: 1 });
    res.status(200).json(stories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createStory = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please choose an image for your story' });
    const gifUrl = typeof req.body?.gifUrl === 'string' ? req.body.gifUrl : '';
    if (gifUrl && !isValidGiphyUrl(gifUrl)) {
      return res.status(400).json({ message: 'Choose a GIF from the GIPHY picker' });
    }
    const musicTrack = typeof req.body?.musicTrack === 'string' ? req.body.musicTrack : '';
    if (!['', 'calm', 'dreamy', 'upbeat'].includes(musicTrack)) {
      return res.status(400).json({ message: 'Choose a supported background music track' });
    }

    const story = await Story.create({
      user: req.user._id,
      imageUrl: uploadedImageUrl(req),
      gifUrl,
      musicTrack,
      expiresAt: new Date(Date.now() + STORY_TTL_MS),
    });
    await story.populate('user', 'username profilePic');
    res.status(201).json(story);
  } catch (error) {
    console.error('Create story failed:', error);
    res.status(500).json({ message: error.message });
  }
};