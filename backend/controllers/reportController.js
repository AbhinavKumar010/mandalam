import mongoose from 'mongoose';
import Post from '../models/Post.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import Message from '../models/Message.js';

export const createReport = async (req, res) => {
  try {
    const { targetType, targetId, postId, reason, details = '' } = req.body;
    const supportedTypes = ['post', 'profile', 'comment', 'message'];
    const supportedReasons = ['spam', 'harassment', 'hate', 'violence', 'nudity', 'scam', 'other'];

    if (
      !supportedTypes.includes(targetType) ||
      !mongoose.Types.ObjectId.isValid(targetId) ||
      !supportedReasons.includes(reason) ||
      typeof details !== 'string' ||
      details.length > 1000
    ) {
      return res.status(400).json({ message: 'Invalid report details' });
    }

    let targetPost;
    let targetUser;
    let targetMessage;
    if (targetType === 'profile') {
      targetUser = await User.findById(targetId).select('_id');
    } else if (targetType === 'message') {
      targetMessage = await Message.findById(targetId).select('sender recipient');
      if (!targetMessage) return res.status(404).json({ message: 'Message not found' });
      if (
        !targetMessage.sender.equals(req.user._id) &&
        !targetMessage.recipient.equals(req.user._id)
      ) {
        return res.status(403).json({ message: 'You cannot report this message' });
      }
      targetUser = await User.findById(targetMessage.sender).select('_id');
    } else {
      if (!mongoose.Types.ObjectId.isValid(targetType === 'post' ? targetId : postId)) {
        return res.status(400).json({ message: 'Invalid post reference' });
      }
      targetPost = await Post.findById(targetType === 'post' ? targetId : postId);
      if (!targetPost) return res.status(404).json({ message: 'Post not found' });

      if (targetType === 'comment') {
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
          return res.status(400).json({ message: 'Invalid comment reference' });
        }
        const comment = targetPost.comments.id(targetId);
        if (!comment) return res.status(404).json({ message: 'Comment not found' });
        targetUser = await User.findById(comment.user).select('_id');
      } else {
        targetUser = await User.findById(targetPost.user).select('_id');
      }
    }

    if (!targetUser) return res.status(404).json({ message: 'Reported profile not found' });
    if (targetUser._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'You cannot report your own content' });
    }

    const report = await Report.create({
      reporter: req.user._id,
      targetType,
      targetId,
      targetPost: targetPost?._id,
      targetMessage: targetMessage?._id,
      targetUser: targetUser._id,
      reason,
      details: details.trim(),
    });

    res.status(201).json({ message: 'Report submitted', reportId: report._id });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'You have already reported this content' });
    }
    console.error('Create report failed:', error);
    res.status(500).json({ message: 'Could not submit report' });
  }
};
