import express from 'express';
import { existsSync } from 'fs';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/db.js';

// Route Imports
import authRoutes from './routes/authRoutes.js';
import postRoutes from './routes/postRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import storyRoutes from './routes/storyRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import userRoutes from './routes/userRoutes.js';
import termsRoutes from './routes/termsRoutes.js';
import adInquiryRoutes from './routes/adInquiryRoutes.js';

// Model Imports for Socket handlers
import Message from './models/Message.js';
import User from './models/User.js';

// Environment variables configuration
dotenv.config();

// Connect Database
connectDB();

const app = express();
const server = http.createServer(app);
const uploadsDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'uploads');

// Initialize Socket.io with permissive CORS for client development
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication required'));

  let decoded;
  try {
    const secret = process.env.JWT_SECRET || (
      process.env.NODE_ENV === 'production' ? null : 'chalchitra-local-development-secret'
    );
    if (!secret) throw new Error('JWT_SECRET must be configured in production');
    decoded = jwt.verify(token, secret);
    if (typeof decoded === 'string' || !decoded.id) {
      throw new Error('Invalid token payload');
    }
  } catch {
    return next(new Error('Invalid authentication token'));
  }

  try {
    const user = await User.findById(decoded.id).select('isSuspended isDeactivated');
    if (!user || user.isSuspended || user.isDeactivated) {
      return next(new Error('This account is currently unavailable'));
    }
    socket.data.userId = decoded.id.toString();
    next();
  } catch (error) {
    console.error('Socket account validation failed:', error);
    next(new Error('Could not validate this account'));
  }
});

app.set('io', io);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', (req, res, next) => {
  const requestedName = path.basename(req.path);
  const parsedName = path.parse(requestedName);
  if (parsedName.ext.toLowerCase() !== '.webp') return next();

  const matchingExtension = ['.png', '.jpg', '.jpeg'].find((extension) =>
    existsSync(path.join(uploadsDirectory, `${parsedName.name}${extension}`))
  );
  if (!matchingExtension) return next();
  const matchingName = `${parsedName.name}${matchingExtension}`;
  return res.redirect(302, `${req.baseUrl}/${encodeURIComponent(matchingName)}`);
});
app.use('/uploads', express.static(uploadsDirectory));

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/terms', termsRoutes);
app.use('/api/ad-inquiries', adInquiryRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', userRoutes);

// Socket.io Real-time Event Management
io.on('connection', (socket) => {
  console.log(`Socket Client Connected: ${socket.id}`);
  socket.join(`user:${socket.data.userId}`);

  const canAccessRoom = (roomId) => {
    const participants = roomId?.split('__');
    return participants?.length === 2 && participants.includes(socket.data.userId);
  };

  socket.on('join_room', (roomId) => {
    if (canAccessRoom(roomId)) socket.join(roomId);
  });

  socket.on('leave_room', (roomId) => {
    if (canAccessRoom(roomId)) socket.leave(roomId);
  });

  socket.on('typing', ({ roomId }) => {
    if (!canAccessRoom(roomId)) return;
    socket.to(roomId).emit('user_typing', { userId: socket.data.userId });
  });

  socket.on('stop_typing', ({ roomId }) => {
    if (!canAccessRoom(roomId)) return;
    socket.to(roomId).emit('user_stop_typing', { userId: socket.data.userId });
  });

  socket.on('mark_as_read', async ({ roomId }) => {
    try {
      if (!canAccessRoom(roomId)) return;

      await Message.updateMany(
        { roomId, recipient: socket.data.userId, read: false },
        { $set: { read: true } }
      );

      io.to(roomId).emit('messages_read', { roomId, readerId: socket.data.userId });
    } catch (err) {
      console.error('Socket mark_as_read error:', err.message);
    }
  });

  socket.on('disconnect', () => {
    console.log(`Socket Client Disconnected: ${socket.id}`);
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode).json({
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
});

// Server Initialization
const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`PinaXOM server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});