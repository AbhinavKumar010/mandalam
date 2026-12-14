import Message from '../models/Message.js';
import User from '../models/User.js';
import mongoose from 'mongoose';
import { isValidGiphyUrl } from '../utils/gifUrl.js';

// @desc    Get all messages for a specific 1-on-1 room
// @route   GET /api/chat/:roomId
export const getRoomMessages = async (req, res) => {
  try {
    const { roomId } = req.params;
    const participants = roomId.split('__');
    if (participants.length !== 2 || !participants.includes(req.user._id.toString())) {
      return res.status(403).json({ message: 'You cannot access this conversation' });
    }

    const messages = await Message.find({ roomId })
      .populate('sender', 'username profilePic fullName')
      .populate('recipient', 'username profilePic fullName')
      .sort({ createdAt: 1 });

    res.status(200).json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all available users to chat with (excluding current user)
// @route   GET /api/chat/users
export const getChatUsers = async (req, res) => {
  try {
    const users = await User.find({
      _id: { $ne: req.user._id, $nin: req.user.blockedUsers || [] },
      blockedUsers: { $nin: [req.user._id] },
      isSuspended: { $ne: true },
      isDeactivated: { $ne: true },
    })
      .select('username fullName profilePic')
      .lean();

    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Save a message directly via REST API (fallback if socket drops)
// @route   POST /api/chat/send
export const saveMessage = async (req, res) => {
  try {
    const { roomId: requestedRoomId, recipientId, text, messageType = 'text', gifUrl } = req.body || {};
    const senderId = req.user._id.toString();
    const trimmedText = typeof text === 'string' ? text.trim() : '';

    if (
      !recipientId ||
      !mongoose.Types.ObjectId.isValid(recipientId) ||
      !['text', 'gif'].includes(messageType) ||
      (messageType === 'text' && !trimmedText) ||
      (messageType === 'gif' && !isValidGiphyUrl(gifUrl))
    ) {
      return res.status(400).json({ message: 'Missing required message parameters' });
    }

    const roomId = [senderId, recipientId.toString()].sort().join('__');
    if (requestedRoomId !== roomId || senderId === recipientId.toString()) {
      return res.status(400).json({ message: 'Invalid conversation' });
    }

    const recipient = await User.findById(recipientId).select('blockedUsers isSuspended isDeactivated');
    if (!recipient) return res.status(404).json({ message: 'Recipient not found' });
    if (
      recipient.isSuspended ||
      recipient.isDeactivated ||
      req.user.blockedUsers?.some((id) => id.toString() === recipientId.toString()) ||
      recipient.blockedUsers?.some((id) => id.toString() === senderId)
    ) {
      return res.status(403).json({ message: 'This conversation is unavailable' });
    }

    const newMessage = await Message.create({
      roomId,
      sender: senderId,
      recipient: recipientId,
      messageType,
      text: trimmedText,
      gifUrl: messageType === 'gif' ? gifUrl : '',
    });

    const populatedMessage = await newMessage.populate(
      'sender',
      'username profilePic fullName'
    );

    const io = req.app.get('io');
    io.to(roomId).emit('receive_message', {
      _id: populatedMessage._id,
      roomId: populatedMessage.roomId,
      senderId: populatedMessage.sender._id.toString(),
      senderName: populatedMessage.sender.username,
      text: populatedMessage.text,
      messageType: populatedMessage.messageType,
      gifUrl: populatedMessage.gifUrl,
      read: populatedMessage.read,
      createdAt: populatedMessage.createdAt,
    });

    res.status(201).json(populatedMessage);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};