import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isAdminUser } from '../config/admin.js';
import { getTermsPolicy } from '../services/termsPolicy.js';

export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('_id username email fullName bio profilePic followers following savedPosts isSuspended isDeactivated termsVersion termsAcceptedAt');
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.status(200).json({
      _id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      bio: user.bio,
      profilePic: user.profilePic,
      followers: user.followers.length,
      following: user.following.length,
      savedPosts: user.savedPosts,
      termsVersion: user.termsVersion,
      termsAcceptedAt: user.termsAcceptedAt,
      isAdmin: isAdminUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateProfilePicture = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Choose a profile picture to upload' });
    }

    const profilePic = req.file.path.startsWith('http')
      ? req.file.path
      : `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { profilePic } },
      { new: true, runValidators: true }
    ).select('profilePic');

    if (!user) return res.status(404).json({ message: 'User not found' });
    res.status(200).json({ profilePic: user.profilePic });
  } catch (error) {
    console.error('Profile picture update failed:', error);
    res.status(500).json({ message: 'Could not update your profile picture' });
  }
};

export const deactivateCurrentAccount = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { isDeactivated: true } },
      { new: true }
    ).select('_id');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.status(200).json({ message: 'Account deactivated. You can reactivate it by logging in again.' });
  } catch (error) {
    console.error('Account deactivation failed:', error);
    res.status(500).json({ message: 'Could not deactivate your account' });
  }
};

const generateToken = (id) => {
  const secret = process.env.JWT_SECRET || (
    process.env.NODE_ENV === 'production' ? null : 'chalchitra-local-development-secret'
  );
  if (!secret) throw new Error('JWT_SECRET must be configured in production');
  return jwt.sign({ id }, secret, { expiresIn: '30d' });
};

// @desc   Register new user
// @route  POST /api/auth/register
export const registerUser = async (req, res) => {
  try {
    const { username, email, password, fullName, acceptedTerms, termsVersion } = req.body;

    if (!username || !email || !password || acceptedTerms !== true) {
      return res.status(400).json({ message: 'Complete all required fields and accept the Terms of Service' });
    }

    const terms = await getTermsPolicy();
    if (termsVersion !== terms.version) {
      return res.status(409).json({
        code: 'TERMS_VERSION_CHANGED',
        message: 'The terms have changed. Review the latest version and accept before signing up.',
      });
    }

    const userExists = await User.findOne({ $or: [{ email }, { username }] });
    if (userExists) {
      return res.status(400).json({ message: 'Username or email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      username,
      email,
      fullName: fullName || '',
      password: hashedPassword,
      termsAcceptedAt: new Date(),
      termsVersion: terms.version,
    });

    res.status(201).json({
      _id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      bio: user.bio,
      profilePic: user.profilePic,
      followers: user.followers.length,
      following: user.following.length,
      savedPosts: user.savedPosts,
      termsVersion: user.termsVersion,
      isAdmin: isAdminUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc   Authenticate user & get token
// @route  POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.isSuspended) {
      return res.status(403).json({
        code: 'ACCOUNT_UNAVAILABLE',
        message: 'This account is suspended. Contact support.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.isDeactivated) {
      return res.status(403).json({
        code: 'ACCOUNT_DEACTIVATED',
        message: 'This account is deactivated. Reactivate it to continue.',
      });
    }

    const terms = await getTermsPolicy();
    res.status(200).json({
      _id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      bio: user.bio,
      profilePic: user.profilePic,
      followers: user.followers.length,
      following: user.following.length,
      savedPosts: user.savedPosts,
      termsVersion: user.termsVersion,
      termsAcceptanceRequired: user.termsVersion !== terms.version,
      isAdmin: isAdminUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const reactivateAccount = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Enter your email and password' });
    }

    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.isSuspended) {
      return res.status(403).json({ message: 'This account is suspended. Contact support.' });
    }

    const terms = await getTermsPolicy();
    user.isDeactivated = false;
    await user.save();
    res.status(200).json({
      _id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      bio: user.bio,
      profilePic: user.profilePic,
      followers: user.followers.length,
      following: user.following.length,
      savedPosts: user.savedPosts,
      termsVersion: user.termsVersion,
      termsAcceptanceRequired: user.termsVersion !== terms.version,
      isAdmin: isAdminUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error('Account reactivation failed:', error);
    res.status(500).json({ message: 'Could not reactivate your account' });
  }
};