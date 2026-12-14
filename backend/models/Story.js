import mongoose from 'mongoose';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const storySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    imageUrl: { type: String, required: true },
    gifUrl: { type: String, default: '' },
    musicTrack: { type: String, enum: ['', 'calm', 'dreamy', 'upbeat'], default: '' },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + STORY_TTL_MS),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Story', storySchema);