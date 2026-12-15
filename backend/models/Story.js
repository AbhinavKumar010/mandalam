import mongoose from 'mongoose';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;
export const STORY_MUSIC_TRACKS = ['', 'calm', 'dreamy', 'upbeat', 'lofi', 'sunset', 'focus', 'playful', 'ambient'];

const storySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    imageUrl: { type: String, required: true },
    text: { type: String, maxlength: 120, default: '' },
    gifUrl: { type: String, default: '' },
    musicTrack: { type: String, enum: STORY_MUSIC_TRACKS, default: '' },
    gifX: { type: Number, min: 0, max: 100, default: 50 },
    gifY: { type: Number, min: 0, max: 100, default: 50 },
    gifScale: { type: Number, min: 0.5, max: 3, default: 1 },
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