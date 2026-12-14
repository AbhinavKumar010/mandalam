import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
    type: {
      type: String,
      enum: ['like', 'comment', 'follow', 'follow_request', 'follow_accepted'],
      required: true,
    },
    followRequestStatus: {
      type: String,
      enum: ['pending', 'canceled', 'accepted', 'declined'],
    },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);