import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import Post from '../models/Post.js';
import User from '../models/User.js';

const containsId = (ids, value) =>
  (ids || []).some((id) => id.toString() === value.toString());

const accountIsUnavailable = (user) => user.isSuspended || user.isDeactivated;

const blockedEitherWay = (first, second) =>
  containsId(first.blockedUsers, second._id) || containsId(second.blockedUsers, first._id);

export const getUserProfile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid profile id' });
    }

    const profile = await User.findById(req.params.userId)
      .select('_id username fullName bio profilePic isPrivate followers following followRequests blockedUsers isSuspended isDeactivated');
    if (!profile || accountIsUnavailable(profile)) {
      return res.status(404).json({ message: 'Profile not found' });
    }
    if (blockedEitherWay(req.user, profile)) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    const isOwner = profile._id.equals(req.user._id);
    const isFollowing = containsId(req.user.following, profile._id);
    const hasRequestedFollow = containsId(profile.followRequests, req.user._id);
    const canViewPosts = isOwner || !profile.isPrivate || isFollowing;
    const posts = canViewPosts
      ? await Post.find({ user: profile._id })
        .populate('user', 'username profilePic')
        .populate('comments.user', 'username profilePic isDeactivated')
        .sort({ createdAt: -1 })
      : [];

    res.status(200).json({
      user: {
        _id: profile._id,
        username: profile.username,
        fullName: profile.fullName,
        bio: profile.bio,
        profilePic: profile.profilePic,
        isPrivate: profile.isPrivate,
        followers: profile.followers.length,
        following: profile.following.length,
        isFollowing,
        hasRequestedFollow,
        isOwner,
        canViewPosts,
      },
      posts: posts.map((post) => {
        post.comments = post.comments.filter((comment) => !comment.user?.isDeactivated);
        return post;
      }),
    });
  } catch (error) {
    console.error('Load profile failed:', error);
    res.status(500).json({ message: 'Could not load this profile' });
  }
};

export const toggleFollow = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid profile id' });
    }
    const target = await User.findById(req.params.userId)
      .select('isPrivate followers following followRequests blockedUsers isSuspended isDeactivated');
    if (!target || accountIsUnavailable(target)) {
      return res.status(404).json({ message: 'Profile not found' });
    }
    if (target._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'You cannot follow yourself' });
    }
    if (blockedEitherWay(req.user, target)) {
      return res.status(403).json({ message: 'This profile is unavailable' });
    }

    const isFollowing = containsId(req.user.following, target._id);
    if (isFollowing) {
      await Promise.all([
        User.updateOne({ _id: req.user._id }, { $pull: { following: target._id } }),
        User.updateOne({ _id: target._id }, { $pull: { followers: req.user._id } }),
      ]);
      return res.status(200).json({
        isFollowing: false,
        hasRequestedFollow: false,
        followers: Math.max(0, target.followers.length - 1),
      });
    }

    if (target.isPrivate) {
      const alreadyRequested = containsId(target.followRequests, req.user._id);
      if (alreadyRequested) {
        await Promise.all([
          User.updateOne({ _id: target._id }, { $pull: { followRequests: req.user._id } }),
          Notification.updateOne(
            { recipient: target._id, actor: req.user._id, type: 'follow_request', followRequestStatus: 'pending' },
            { $set: { followRequestStatus: 'canceled', isRead: true } }
          ),
        ]);
        return res.status(200).json({
          isFollowing: false,
          hasRequestedFollow: false,
          followers: target.followers.length,
        });
      }

      await User.updateOne({ _id: target._id }, { $addToSet: { followRequests: req.user._id } });
      await Notification.create({
        recipient: target._id,
        actor: req.user._id,
        type: 'follow_request',
        followRequestStatus: 'pending',
      });
      return res.status(200).json({
        isFollowing: false,
        hasRequestedFollow: true,
        followers: target.followers.length,
      });
    }

    await Promise.all([
      User.updateOne({ _id: req.user._id }, { $addToSet: { following: target._id } }),
      User.updateOne({ _id: target._id }, { $addToSet: { followers: req.user._id } }),
      Notification.create({ recipient: target._id, actor: req.user._id, type: 'follow' }),
    ]);
    res.status(200).json({
      isFollowing: true,
      hasRequestedFollow: false,
      followers: target.followers.length + 1,
    });
  } catch (error) {
    console.error('Follow update failed:', error);
    res.status(500).json({ message: 'Could not update follow status' });
  }
};

export const reviewFollowRequest = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.requesterId)) {
      return res.status(400).json({ message: 'Invalid requester id' });
    }
    const { action } = req.body;
    if (!['accept', 'decline'].includes(action)) {
      return res.status(400).json({ message: 'Choose accept or decline' });
    }

    const requesterId = new mongoose.Types.ObjectId(req.params.requesterId);
    const request = await Notification.findOne({
      recipient: req.user._id,
      actor: requesterId,
      type: 'follow_request',
      followRequestStatus: 'pending',
    });
    if (!request || !containsId(req.user.followRequests, requesterId)) {
      return res.status(404).json({ message: 'Follow request not found' });
    }

    const requester = await User.findById(requesterId).select('following blockedUsers isSuspended isDeactivated');
    if (!requester || accountIsUnavailable(requester) || blockedEitherWay(req.user, requester)) {
      return res.status(404).json({ message: 'Follow request is no longer available' });
    }

    await User.updateOne({ _id: req.user._id }, { $pull: { followRequests: requesterId } });
    request.followRequestStatus = action === 'accept' ? 'accepted' : 'declined';
    request.isRead = true;

    if (action === 'accept') {
      await Promise.all([
        User.updateOne({ _id: req.user._id }, { $addToSet: { followers: requesterId } }),
        User.updateOne({ _id: requesterId }, { $addToSet: { following: req.user._id } }),
        Notification.create({
          recipient: requesterId,
          actor: req.user._id,
          type: 'follow_accepted',
        }),
      ]);
    }
    await request.save();
    res.status(200).json({ status: request.followRequestStatus });
  } catch (error) {
    console.error('Review follow request failed:', error);
    res.status(500).json({ message: 'Could not review follow request' });
  }
};
