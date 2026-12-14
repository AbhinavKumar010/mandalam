import mongoose from 'mongoose';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const storySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    imageUrl: { type: String, required: true },
    text: { type: String, maxlength: 120, default: '' },
    gifUrl: { type: String, default: '' },
    musicTrack: { type: String, enum: ['', 'calm', 'dreamy', 'upbeat'], default: '' },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    hiddenFrom: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
      select: false,
    },
    comments: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        text: { type: String, required: true, maxlength: 1000 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + STORY_TTL_MS),
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_document, value) => {
        delete value.hiddenFrom;
        return value;
      },
    },
  }
);

export default mongoose.model('Story', storySchema);