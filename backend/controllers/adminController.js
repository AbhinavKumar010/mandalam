import mongoose from 'mongoose';
import { isAdminUser } from '../config/admin.js';
import Post from '../models/Post.js';
import Message from '../models/Message.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import AdInquiry from '../models/AdInquiry.js';
import { getTermsPolicy, publishTermsPolicy } from '../services/termsPolicy.js';

export const getAdminOverview = async (req, res) => {
  try {
    const [totalUsers, activeUsers, suspendedUsers, deactivatedUsers, openReports, newAdInquiries] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isSuspended: { $ne: true }, isDeactivated: { $ne: true } }),
      User.countDocuments({ isSuspended: true }),
      User.countDocuments({ isDeactivated: true }),
      Report.countDocuments({ status: 'open' }),
      AdInquiry.countDocuments({ status: 'new' }),
    ]);
    res.status(200).json({ totalUsers, activeUsers, suspendedUsers, deactivatedUsers, openReports, newAdInquiries });
  } catch (error) {
    console.error('Admin overview loading failed:', error);
    res.status(500).json({ message: 'Could not load admin overview' });
  }
};

export const getAdminTerms = async (req, res) => {
  try {
    const terms = await getTermsPolicy();
    res.status(200).json({
      version: terms.version,
      content: terms.content,
      effectiveAt: terms.effectiveAt,
    });
  } catch (error) {
    console.error('Admin terms loading failed:', error);
    res.status(500).json({ message: 'Could not load the terms editor' });
  }
};

export const updateAdminTerms = async (req, res) => {
  try {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (content.length < 50 || content.length > 20000) {
      return res.status(400).json({ message: 'Terms must be between 50 and 20,000 characters' });
    }
    const terms = await publishTermsPolicy(content);
    res.status(200).json({
      version: terms.version,
      content: terms.content,
      effectiveAt: terms.effectiveAt,
    });
  } catch (error) {
    console.error('Admin terms update failed:', error);
    res.status(500).json({ message: 'Could not publish the updated terms' });
  }
};

const pageOptions = (query) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 50));
  return { page, limit, skip: (page - 1) * limit };
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getAdminUsers = async (req, res) => {
  try {
    const { page, limit, skip } = pageOptions(req.query);
    const filter = {};
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const search = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [
        { username: search },
        { fullName: search },
        { email: search },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('_id username email fullName profilePic createdAt isSuspended isDeactivated')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const listedUsers = users.map((user) => ({ ...user, isAdmin: isAdminUser(user) }));
    res.status(200).json({ users: listedUsers, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    console.error('Admin user listing failed:', error);
    res.status(500).json({ message: 'Could not load user profiles' });
  }
};

export const getAdminReports = async (req, res) => {
  try {
    const { page, limit, skip } = pageOptions(req.query);
    const filter = {};
    if (['open', 'resolved', 'dismissed'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .populate('reporter', 'username profilePic')
        .populate('targetUser', 'username profilePic email isSuspended isDeactivated')
        .populate({
          path: 'targetPost',
          select: 'caption mediaUrl imageUrl videoUrl mediaType user comments',
          populate: [
            { path: 'user', select: 'username profilePic' },
            { path: 'comments.user', select: 'username profilePic' },
          ],
        })
        .populate('targetMessage', 'messageType text mediaUrl mediaMimeType sender recipient createdAt')
        .populate('reviewedBy', 'username')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Report.countDocuments(filter),
    ]);

    res.status(200).json({ reports, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    console.error('Admin report listing failed:', error);
    res.status(500).json({ message: 'Could not load reports' });
  }
};

export const getAdminAdInquiries = async (req, res) => {
  try {
    const { page, limit, skip } = pageOptions(req.query);
    const filter = ['new', 'contacted', 'closed'].includes(req.query.status)
      ? { status: req.query.status }
      : {};
    const [inquiries, total, newCount] = await Promise.all([
      AdInquiry.find(filter)
        .populate('user', 'username fullName profilePic')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AdInquiry.countDocuments(filter),
      AdInquiry.countDocuments({ status: 'new' }),
    ]);
    res.status(200).json({ inquiries, total, newCount, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    console.error('Admin promotion requests loading failed:', error);
    res.status(500).json({ message: 'Could not load promotion requests' });
  }
};

export const updateAdInquiryStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.inquiryId)) {
      return res.status(400).json({ message: 'Invalid promotion request' });
    }
    const { status } = req.body || {};
    if (!['new', 'contacted', 'closed'].includes(status)) {
      return res.status(400).json({ message: 'Choose new, contacted, or closed' });
    }
    const inquiry = await AdInquiry.findByIdAndUpdate(
      req.params.inquiryId,
      { $set: { status, reviewedBy: req.user._id, reviewedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!inquiry) return res.status(404).json({ message: 'Promotion request not found' });
    res.status(200).json({ _id: inquiry._id, status: inquiry.status });
  } catch (error) {
    console.error('Promotion request update failed:', error);
    res.status(500).json({ message: 'Could not update the promotion request' });
  }
};

export const updateReportStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.reportId)) {
      return res.status(400).json({ message: 'Invalid report id' });
    }
    const { status } = req.body;
    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ message: 'Choose resolved or dismissed' });
    }

    const report = await Report.findByIdAndUpdate(
      req.params.reportId,
      { status, reviewedBy: req.user._id, reviewedAt: new Date() },
      { new: true, runValidators: true }
    );
    if (!report) return res.status(404).json({ message: 'Report not found' });
    res.status(200).json(report);
  } catch (error) {
    console.error('Report review failed:', error);
    res.status(500).json({ message: 'Could not update report' });
  }
};

export const removeReportedContent = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.reportId)) {
      return res.status(400).json({ message: 'Invalid report id' });
    }
    const report = await Report.findById(req.params.reportId);
    if (!report) return res.status(404).json({ message: 'Report not found' });

    if (report.targetType === 'post') {
      await Post.findByIdAndDelete(report.targetPost);
    } else if (report.targetType === 'comment') {
      const post = await Post.findById(report.targetPost);
      if (!post) return res.status(404).json({ message: 'Reported post no longer exists' });
      const comment = post.comments.id(report.targetId);
      if (!comment) return res.status(404).json({ message: 'Reported comment no longer exists' });
      comment.deleteOne();
      await post.save();
    } else if (report.targetType === 'message') {
      const message = await Message.findById(report.targetMessage);
      if (!message) return res.status(404).json({ message: 'Reported message no longer exists' });
      message.deletedForEveryone = true;
      await message.save();
      req.app.get('io').to(message.roomId).emit('message_deleted', {
        messageId: message._id.toString(),
        deletedForEveryone: true,
        userId: '',
      });
    } else {
      return res.status(400).json({ message: 'Deactivate the reported profile from the profile list' });
    }

    report.status = 'resolved';
    report.reviewedBy = req.user._id;
    report.reviewedAt = new Date();
    await report.save();
    res.status(200).json({ message: 'Reported content removed' });
  } catch (error) {
    console.error('Reported content removal failed:', error);
    res.status(500).json({ message: 'Could not remove reported content' });
  }
};

export const updateUserStatus = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    const { action } = req.body;
    const updates = {
      suspend: { isSuspended: true, isDeactivated: false },
      restore: { isSuspended: false },
      deactivate: { isDeactivated: true, isSuspended: false },
      reactivate: { isDeactivated: false, isSuspended: false },
    }[action];
    if (!updates) return res.status(400).json({ message: 'Unsupported account action' });

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (isAdminUser(user)) {
      return res.status(400).json({ message: 'Allowlisted admin accounts cannot be moderated here' });
    }

    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('_id username isSuspended isDeactivated');
    if (!updatedUser) return res.status(404).json({ message: 'User not found' });

    if (updatedUser.isSuspended || updatedUser.isDeactivated) {
      const io = req.app.get('io');
      io?.in(`user:${updatedUser._id}`).disconnectSockets(true);
    }
    res.status(200).json({
      _id: updatedUser._id,
      username: updatedUser.username,
      isSuspended: updatedUser.isSuspended,
      isDeactivated: updatedUser.isDeactivated,
    });
  } catch (error) {
    console.error('Admin account moderation failed:', error);
    const message = process.env.NODE_ENV === 'production'
      ? 'Could not update account status'
      : error.message;
    res.status(500).json({ message });
  }
};

