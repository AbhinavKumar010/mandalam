import mongoose from 'mongoose';
import Post from '../models/Post.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { isValidGiphyUrl } from '../utils/gifUrl.js';
import { getContentFeatures, getContentInterestScore } from '../utils/contentInterests.js';

const notifyPostOwner = async (post, actorId, type) => {
  if (post.user.toString() === actorId.toString()) return;
  try {
    await Notification.create({ recipient: post.user, actor: actorId, post: post._id, type });
  } catch (error) {
    console.error('Create post notification failed:', error);
  }
};

const canViewPost = async (post, viewer) => {
  const ownerId = post.user?._id || post.user;
  if (ownerId.toString() === viewer._id.toString()) return true;

  const owner = await User.findById(ownerId)
    .select('isPrivate followers blockedUsers isSuspended isDeactivated');
  if (!owner || owner.isSuspended || owner.isDeactivated) return false;
  if (
    owner.blockedUsers.some((id) => id.equals(viewer._id)) ||
    (viewer.blockedUsers || []).some((id) => id.equals(owner._id))
  ) return false;
  return !owner.isPrivate || owner.followers.some((id) => id.equals(viewer._id));
};

const hideDeactivatedComments = (posts) => {
  posts.forEach((post) => {
    if (Array.isArray(post.comments)) {
      post.comments = post.comments.filter((comment) => !comment.user?.isDeactivated);
    }
  });
  return posts;
};

const recordContentInterest = async (viewerId, post, weight) => {
  if (post.user.toString() === viewerId.toString()) return;
  const increments = Object.fromEntries(
    getContentFeatures(post).map((feature) => [`contentInterests.${feature}`, weight])
  );
  if (!Object.keys(increments).length) return;

  try {
    await User.updateOne({ _id: viewerId }, { $inc: increments });
  } catch (error) {
    console.error('Record content interest failed:', error);
  }
};

// Create a post
export const createPost = async (req, res) => {
  try {
    if (req.body?.mediaType === 'gif') {
      const gifUrl = req.body.gifUrl;
      if (!isValidGiphyUrl(gifUrl)) {
        return res.status(400).json({ message: 'Choose a GIF from the GIPHY picker' });
      }
      const gifPost = await Post.create({
        caption: typeof req.body.caption === 'string' ? req.body.caption : '',
        mediaUrl: gifUrl,
        imageUrl: gifUrl,
        mediaType: 'gif',
        user: req.user._id,
      });
      await gifPost.populate('user', 'username profilePic');
      return res.status(201).json(gifPost);
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an image or video' });
    }
    const mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
    const mediaUrl = req.file.path;
    const newPost = new Post({
      caption: req.body.caption || '',
      mediaUrl,
      mediaType,
      ...(mediaType === 'video' ? { videoUrl: mediaUrl } : { imageUrl: mediaUrl }),
      user: req.user._id,
    });
    const savedPost = await newPost.save();
    await savedPost.populate('user', 'username profilePic');
    res.status(201).json(savedPost);
  } catch (error) {
    console.error('Create post failed:', error);
    res.status(500).json({ message: error.message });
  }
};

export const updatePostCaption = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' });
    }
    if (typeof req.body?.caption !== 'string' || req.body.caption.length > 2200) {
      return res.status(400).json({ message: 'Captions must be 2200 characters or fewer' });
    }

    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only edit your own post captions' });
    }

    post.caption = req.body.caption.trim();
    await post.save();
    await post.populate('user', 'username profilePic');
    res.status(200).json(post);
  } catch (error) {
    console.error('Post caption update failed:', error);
    res.status(500).json({ message: 'Could not update the post caption' });
  }
};

// Get Feed Posts
export const getFeedPosts = async (req, res) => {
  try {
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
    const posts = await Post.find({ user: { $in: visibleUsers } })
      .populate('user', 'username profilePic')
      .populate('comments.user', 'username profilePic isDeactivated')
      .sort({ createdAt: -1 });
    const viewer = await User.findById(req.user._id).select('+contentInterests').lean();
    const interestProfile = viewer?.contentInterests || {};
    const rankedPosts = posts
      .map((post) => ({
        post,
        score: new Date(post.createdAt).getTime() +
          getContentInterestScore(post, interestProfile) * 12 * 60 * 60 * 1000,
      }))
      .sort((first, second) =>
        second.score - first.score ||
        new Date(second.post.createdAt).getTime() - new Date(first.post.createdAt).getTime()
      )
      .map(({ post }) => post);
    res.status(200).json(hideDeactivatedComments(rankedPosts));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSavedPosts = async (req, res) => {
  try {
    const savedIds = (req.user.savedPosts || []).map((id) => id.toString());
    const visibleUsers = await User.find({
      $and: [
        { isSuspended: { $ne: true } },
        { isDeactivated: { $ne: true } },
        { blockedUsers: { $nin: [req.user._id] } },
        { $or: [{ isPrivate: { $ne: true } }, { followers: req.user._id }, { _id: req.user._id }] },
      ],
    }).distinct('_id');
    const posts = await Post.find({ _id: { $in: savedIds } })
      .populate('user', 'username profilePic')
      .populate('comments.user', 'username profilePic isDeactivated')
      .where('user').in(visibleUsers)
      .lean();
    const postsById = new Map(posts.map((post) => [post._id.toString(), post]));
    res.status(200).json(hideDeactivatedComments(savedIds.map((id) => postsById.get(id)).filter(Boolean)));
  } catch (error) {
    console.error('Load saved posts failed:', error);
    res.status(500).json({ message: 'Could not load saved posts' });
  }
};

export const toggleSavePost = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (!(await canViewPost(post, req.user))) {
      return res.status(403).json({ message: 'You cannot save this post' });
    }

    const savedPosts = req.user.savedPosts || [];
    const isSaved = savedPosts.some((id) => id.toString() === post._id.toString());
    req.user.savedPosts = isSaved
      ? savedPosts.filter((id) => id.toString() !== post._id.toString())
      : [...savedPosts, post._id];
    await req.user.save();
    if (!isSaved) await recordContentInterest(req.user._id, post, 2);
    res.status(200).json({ saved: !isSaved });
  } catch (error) {
    console.error('Save post update failed:', error);
    res.status(500).json({ message: 'Could not update saved posts' });
  }
};

// Like / Unlike Post
export const toggleLikePost = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (!(await canViewPost(post, req.user))) {
      return res.status(403).json({ message: 'You cannot interact with this post' });
    }

    const isLiked = post.likes.includes(req.user._id);
    if (isLiked) {
      post.likes = post.likes.filter((userId) => userId.toString() !== req.user._id.toString());
    } else {
      post.likes.push(req.user._id);
    }
    await post.save();
    if (!isLiked) await notifyPostOwner(post, req.user._id, 'like');
    if (!isLiked) await recordContentInterest(req.user._id, post, 1);
    res.status(200).json(post.likes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Add Comment
export const addComment = async (req, res) => {
  try {
    const { text } = req.body;
    if (typeof text !== 'string' || !text.trim() || text.length > 1000) {
      return res.status(400).json({ message: 'Comments must contain 1 to 1000 characters' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid post id' });
    }
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    if (!(await canViewPost(post, req.user))) {
      return res.status(403).json({ message: 'You cannot interact with this post' });
    }

    const comment = { user: req.user._id, text: text.trim() };
    post.comments.push(comment);
    await post.save();
    await notifyPostOwner(post, req.user._id, 'comment');
    await recordContentInterest(req.user._id, post, 2);

    const updatedPost = await Post.findById(req.params.id).populate('comments.user', 'username profilePic');
    res.status(201).json(updatedPost.comments);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};