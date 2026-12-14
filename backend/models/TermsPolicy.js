import mongoose from 'mongoose';

const termsPolicySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'current' },
    version: { type: String, required: true },
    content: { type: String, required: true },
    effectiveAt: { type: Date, required: true },
  },
  { timestamps: true }
);

export default mongoose.model('TermsPolicy', termsPolicySchema);
