import mongoose from 'mongoose';
import Story, { STORY_MUSIC_TRACKS, STORY_TTL_MS } from '../models/Story.js';
import User from '../models/User.js';
import { isValidGiphyUrl } from '../utils/gifUrl.js';

const parseStoryGifTransform = (body, fallback = { x: 50, y: 50, scale: 1 }) => {
  const transform = {
    x: body.gifX === undefined ? fallback.x : Number(body.gifX),
    y: body.gifY === undefined ? fallback.y : Number(body.gifY),
    scale: body.gifScale === undefined ? fallback.scale : Number(body.gifScale),
  };
  if (
    !Number.isFinite(transform.x) || transform.x < 0 || transform.x > 100 ||
    !Number.isFinite(transform.y) || transform.y < 0 || transform.y > 100 ||
    !Number.isFinite(transform.scale) || transform.scale < 0.5 || transform.scale > 3
  ) {
    return null;
  }
  return transform;
};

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
      $or: [
        { user: req.user._id },
        { hiddenFrom: { $ne: req.user._id } },
      ],
    })
      .populate('user', 'username profilePic')
      .populate('comments.user', 'username profilePic isDeactivated')
      .sort({ createdAt: 1 });
    stories.forEach((story) => {
      story.comments = story.comments.filter((comment) => comment.user && !comment.user.isDeactivated);
    });
    res.status(200).json(stories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const requireStoryOwner = async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid story id' });
  }

  try {
    const story = await Story.findById(req.params.id).select('+hiddenFrom');
    if (!story) return res.status(404).json({ message: 'Story not found' });
    if (story.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only manage your own story' });
    }

    req.story = story;
    return next();
  } catch (error) {
    console.error('Authorize story management failed:', error);
    return res.status(500).json({ message: 'Could not verify story ownership' });
  }
};

export const requireVisibleStory = async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid story id' });
  }

  try {
    const story = await Story.findById(req.params.id).select('+hiddenFrom');
    const now = Date.now();
    if (
      !story ||
      new Date(story.createdAt).getTime() <= now - STORY_TTL_MS ||
      new Date(story.expiresAt).getTime() <= now
    ) {
      return res.status(404).json({ message: 'Story not found' });
    }

    if (!story.user.equals(req.user._id)) {
      const owner = await User.findById(story.user)
        .select('isPrivate followers blockedUsers isSuspended isDeactivated');
      const isBlocked = (req.user.blockedUsers || []).some((id) => id.equals(story.user)) ||
        owner?.blockedUsers.some((id) => id.equals(req.user._id));
      const isHidden = story.hiddenFrom.some((id) => id.equals(req.user._id));
      const isFollowing = owner?.followers.some((id) => id.equals(req.user._id));
      if (
        !owner ||
        owner.isSuspended ||
        owner.isDeactivated ||
        isBlocked ||
        isHidden ||
        (owner.isPrivate && !isFollowing)
      ) {
        return res.status(404).json({ message: 'Story not found' });
      }
    }

    req.story = story;
    return next();
  } catch (error) {
    console.error('Check story visibility failed:', error);
    return res.status(500).json({ message: 'Could not verify story visibility' });
  }
};

export const createStory = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please choose an image for your story' });
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (text.length > 120) {
      return res.status(400).json({ message: 'Story text must be 120 characters or fewer' });
    }
    const gifUrl = typeof req.body?.gifUrl === 'string' ? req.body.gifUrl : '';
    if (gifUrl && !isValidGiphyUrl(gifUrl)) {
      return res.status(400).json({ message: 'Choose a GIF from the GIPHY picker' });
    }
    const musicTrack = typeof req.body?.musicTrack === 'string' ? req.body.musicTrack : '';
    if (!STORY_MUSIC_TRACKS.includes(musicTrack)) {
      return res.status(400).json({ message: 'Choose a supported background music track' });
    }
    const gifTransform = parseStoryGifTransform(req.body || {});
    if (!gifTransform) {
      return res.status(400).json({ message: 'GIF placement values are invalid' });
    }

    const story = await Story.create({
      user: req.user._id,
      imageUrl: req.file.path,
      text,
      gifUrl,
      musicTrack,
      gifX: gifTransform.x,
      gifY: gifTransform.y,
      gifScale: gifTransform.scale,
      expiresAt: new Date(Date.now() + STORY_TTL_MS),
    });
    await story.populate('user', 'username profilePic');
    res.status(201).json(story);
  } catch (error) {
    console.error('Create story failed:', error);
    res.status(500).json({ message: error.message });
  }
};

export const addStoryComment = async (req, res) => {
  try {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 1000) {
      return res.status(400).json({ message: 'Comments must contain 1 to 1000 characters' });
    }

    const { story } = req;
    story.comments.push({ user: req.user._id, text: text.trim() });
    await story.save();
    await story.populate('comments.user', 'username profilePic');
    const comment = story.comments[story.comments.length - 1];
    res.status(201).json(comment);
  } catch (error) {
    console.error('Create story comment failed:', error);
    res.status(500).json({ message: 'Could not post your comment' });
  }
};

export const toggleLikeStory = async (req, res) => {
  try {
    const { story } = req;
    const userId = req.user._id.toString();
    const likes = story.likes || [];
    const liked = likes.some((id) => id.toString() === userId);

    if (liked) {
      story.likes = likes.filter((id) => id.toString() !== userId);
    } else {
      story.likes = [...likes, req.user._id];
    }

    await story.save();
    res.status(200).json({ likes: story.likes, liked: !liked });
  } catch (error) {
    console.error('Toggle story like failed:', error);
    res.status(500).json({ message: 'Could not update story like' });
  }
};

export const getStoryAudience = async (req, res) => {
  try {
    const { story } = req;
    const userIds = [...new Set([
      ...(req.user.followers || []).map((id) => id.toString()),
      ...story.hiddenFrom.map((id) => id.toString()),
    ])];
    const users = await User.find({
      _id: { $in: userIds, $nin: req.user.blockedUsers || [] },
      isSuspended: { $ne: true },
      isDeactivated: { $ne: true },
      blockedUsers: { $nin: [req.user._id] },
    })
      .select('_id username fullName profilePic')
      .sort({ username: 1 });

    res.status(200).json({
      users,
      hiddenUserIds: story.hiddenFrom.map((id) => id.toString()),
    });
  } catch (error) {
    console.error('Load story audience failed:', error);
    res.status(500).json({ message: 'Could not load story audience' });
  }
};

export const updateStoryHiddenUsers = async (req, res) => {
  try {
    if (!Array.isArray(req.body?.userIds) ||
      req.body.userIds.some((userId) => typeof userId !== 'string' || !mongoose.Types.ObjectId.isValid(userId))) {
      return res.status(400).json({ message: 'Choose valid users to hide this story from' });
    }

    const { story } = req;
    const allowedUserIds = new Set([
      ...(req.user.followers || []).map((id) => id.toString()),
      ...story.hiddenFrom.map((id) => id.toString()),
    ]);
    const hiddenUserIds = [...new Set(req.body.userIds)];
    if (
      hiddenUserIds.includes(req.user._id.toString()) ||
      hiddenUserIds.some((userId) => !allowedUserIds.has(userId))
    ) {
      return res.status(400).json({ message: 'Stories can only be hidden from your followers' });
    }

    story.hiddenFrom = hiddenUserIds;
    await story.save();
    res.status(200).json({ hiddenUserIds });
  } catch (error) {
    console.error('Update story audience failed:', error);
    res.status(500).json({ message: 'Could not update story audience' });
  }
};

export const updateStory = async (req, res) => {
  try {
    const { story } = req;

    if (req.body?.text !== undefined) {
      if (typeof req.body.text !== 'string' || req.body.text.length > 120) {
        return res.status(400).json({ message: 'Story text must be 120 characters or fewer' });
      }
      story.text = req.body.text.trim();
    }
    if (req.body?.gifUrl !== undefined) {
      if (typeof req.body.gifUrl !== 'string' || (req.body.gifUrl && !isValidGiphyUrl(req.body.gifUrl))) {
        return res.status(400).json({ message: 'Choose a GIF from the GIPHY picker' });
      }
      story.gifUrl = req.body.gifUrl;
    }
    if (req.body?.musicTrack !== undefined) {
      if (!STORY_MUSIC_TRACKS.includes(req.body.musicTrack)) {
        return res.status(400).json({ message: 'Choose a supported background music track' });
      }
      story.musicTrack = req.body.musicTrack;
    }
    const hasGifTransform = ['gifX', 'gifY', 'gifScale'].some((key) => req.body?.[key] !== undefined);
    if (hasGifTransform) {
      const gifTransform = parseStoryGifTransform(req.body, {
        x: story.gifX,
        y: story.gifY,
        scale: story.gifScale,
      });
      if (!gifTransform) {
        return res.status(400).json({ message: 'GIF placement values are invalid' });
      }
      story.gifX = gifTransform.x;
      story.gifY = gifTransform.y;
      story.gifScale = gifTransform.scale;
    }
    if (req.file) story.imageUrl = req.file.path;
    if (!req.file && req.body?.text === undefined && req.body?.gifUrl === undefined &&
      req.body?.musicTrack === undefined && !hasGifTransform) {
      return res.status(400).json({ message: 'Make a change before saving your story' });
    }

    await story.save();
    await story.populate('user', 'username profilePic');
    await story.populate('comments.user', 'username profilePic isDeactivated');
    story.comments = story.comments.filter((comment) => comment.user && !comment.user.isDeactivated);
    res.status(200).json(story);
  } catch (error) {
    console.error('Update story failed:', error);
    res.status(500).json({ message: 'Could not update this story' });
  }
};

export const deleteStory = async (req, res) => {
  try {
    const { story } = req;

    await story.deleteOne();
    res.status(200).json({ message: 'Story deleted' });
  } catch (error) {
    console.error('Delete story failed:', error);
    res.status(500).json({ message: 'Could not delete this story' });
  }
};