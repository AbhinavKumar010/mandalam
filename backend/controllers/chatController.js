import Message from '../models/Message.js';
import User from '../models/User.js';
import mongoose from 'mongoose';
import { isValidGiphyUrl } from '../utils/gifUrl.js';

const getConversationPeer = async (req, roomId, recipientId) => {
  if (typeof roomId !== 'string') {
    return { error: { status: 400, message: 'Invalid conversation' } };
  }
  const participants = roomId.split('__');
  if (
    participants.length !== 2 ||
    participants.some((id) => !mongoose.Types.ObjectId.isValid(id)) ||
    participants.slice().sort().join('__') !== roomId ||
    !participants.includes(req.user._id.toString())
  ) {
    return { error: { status: 403, message: 'You cannot access this conversation' } };
  }

  const peerId = participants.find((id) => id !== req.user._id.toString());
  if (recipientId && recipientId.toString() !== peerId) {
    return { error: { status: 400, message: 'Invalid conversation recipient' } };
  }

  const peer = await User.findById(peerId).select('blockedUsers isSuspended isDeactivated');
  if (!peer || peer.isSuspended || peer.isDeactivated) {
    return { error: { status: 404, message: 'Conversation participant not found' } };
  }
  const isBlocked = (req.user.blockedUsers || []).some((id) => id.toString() === peerId) ||
    (peer.blockedUsers || []).some((id) => id.toString() === req.user._id.toString());
  if (isBlocked) return { error: { status: 403, message: 'This conversation is unavailable' } };
  return { peer };
};

const presentMessage = (message) => {
  const value = message.toObject ? message.toObject() : { ...message };
  delete value.deletedFor;
  if (value.deletedForEveryone) {
    value.messageType = 'deleted';
    value.text = '';
    value.gifUrl = '';
    value.mediaUrl = '';
    value.mediaMimeType = '';
    value.duration = 0;
  }
  return value;
};

const emitMessage = (req, message, sender) => {
  req.app.get('io').to(message.roomId).emit('receive_message', {
    _id: message._id,
    roomId: message.roomId,
    senderId: sender._id.toString(),
    senderName: sender.username,
    text: message.text,
    messageType: message.messageType,
    gifUrl: message.gifUrl,
    mediaUrl: message.mediaUrl,
    mediaMimeType: message.mediaMimeType,
    duration: message.duration,
    deletedForEveryone: message.deletedForEveryone,
    read: message.read,
    createdAt: message.createdAt,
  });
};

// @desc    Get all messages for a specific 1-on-1 room
// @route   GET /api/chat/:roomId
export const getRoomMessages = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { error } = await getConversationPeer(req, roomId);
    if (error) return res.status(error.status).json({ message: error.message });

    const messages = await Message.find({
      roomId,
      deletedFor: { $ne: req.user._id },
    })
      .populate('sender', 'username profilePic fullName')
      .populate('recipient', 'username profilePic fullName')
      .sort({ createdAt: 1 });

    res.status(200).json(messages.map(presentMessage));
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

    const { error } = await getConversationPeer(req, requestedRoomId, recipientId);
    if (error) return res.status(error.status).json({ message: error.message });
    const roomId = requestedRoomId;

    const newMessage = await Message.create({
      roomId,
      sender: req.user._id,
      recipient: recipientId,
      messageType,
      text: trimmedText,
      gifUrl: messageType === 'gif' ? gifUrl : '',
    });

    const populatedMessage = await newMessage.populate(
      'sender',
      'username profilePic fullName'
    );

    emitMessage(req, populatedMessage, populatedMessage.sender);
    res.status(201).json(presentMessage(populatedMessage));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const saveMediaMessage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose an image or record a voice message' });
    const { roomId: requestedRoomId, recipientId } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ message: 'Invalid conversation recipient' });
    }

    const { error } = await getConversationPeer(req, requestedRoomId, recipientId);
    if (error) return res.status(error.status).json({ message: error.message });

    const isImage = req.file.mimetype.startsWith('image/');
    const isAudio = req.file.mimetype.startsWith('audio/');
    if (!isImage && !isAudio) {
      return res.status(400).json({ message: 'Only images and voice recordings can be sent here' });
    }

    const parsedDuration = Number(req.body?.duration);
    const duration = Number.isFinite(parsedDuration)
      ? Math.min(60, Math.max(0, Math.round(parsedDuration)))
      : 0;
    if (isAudio && duration < 1) {
      return res.status(400).json({ message: 'Voice messages must be at least one second long' });
    }

    const message = await Message.create({
      roomId: requestedRoomId,
      sender: req.user._id,
      recipient: recipientId,
      messageType: isImage ? 'image' : 'voice',
      mediaUrl: req.file.path,
      mediaMimeType: req.file.mimetype,
      duration: isAudio ? duration : 0,
    });
    await message.populate('sender', 'username profilePic fullName');
    emitMessage(req, message, message.sender);
    res.status(201).json(presentMessage(message));
  } catch (error) {
    console.error('Send chat media failed:', error);
    res.status(500).json({ message: 'Could not send this media message' });
  }
};

export const deleteMessage = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.messageId)) {
      return res.status(400).json({ message: 'Invalid message id' });
    }
    const { scope } = req.body || {};
    if (!['for-me', 'for-everyone'].includes(scope)) {
      return res.status(400).json({ message: 'Choose whether to delete this message for you or everyone' });
    }

    const message = await Message.findById(req.params.messageId);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    const userId = req.user._id.toString();
    const isParticipant = message.sender.toString() === userId || message.recipient.toString() === userId;
    if (!isParticipant) return res.status(403).json({ message: 'You cannot delete this message' });
    if (scope === 'for-everyone' && message.sender.toString() !== userId) {
      return res.status(403).json({ message: 'Only the sender can delete a message for everyone' });
    }

    if (scope === 'for-everyone') {
      message.deletedForEveryone = true;
      await message.save();
    } else {
      await Message.updateOne(
        { _id: message._id },
        { $addToSet: { deletedFor: req.user._id } }
      );
    }

    req.app.get('io').to(message.roomId).emit('message_deleted', {
      messageId: message._id.toString(),
      deletedForEveryone: scope === 'for-everyone',
      userId,
    });
    res.status(200).json({ messageId: message._id.toString(), scope });
  } catch (error) {
    console.error('Delete chat message failed:', error);
    res.status(500).json({ message: 'Could not delete this message' });
  }
};