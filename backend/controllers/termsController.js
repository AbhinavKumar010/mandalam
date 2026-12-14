import User from '../models/User.js';
import { getTermsPolicy } from '../services/termsPolicy.js';

export const getCurrentTerms = async (req, res) => {
  try {
    const terms = await getTermsPolicy();
    res.status(200).json({
      version: terms.version,
      content: terms.content,
      effectiveAt: terms.effectiveAt,
    });
  } catch (error) {
    console.error('Terms loading failed:', error);
    res.status(500).json({ message: 'Could not load the current terms' });
  }
};

export const acceptCurrentTerms = async (req, res) => {
  try {
    const terms = await getTermsPolicy();
    if (req.body?.version !== terms.version) {
      return res.status(409).json({
        code: 'TERMS_VERSION_CHANGED',
        message: 'The terms have changed. Review the latest version and accept again.',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { termsAcceptedAt: new Date(), termsVersion: terms.version } },
      { new: true }
    ).select('termsVersion termsAcceptedAt');
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.status(200).json({
      termsVersion: user.termsVersion,
      termsAcceptedAt: user.termsAcceptedAt,
    });
  } catch (error) {
    console.error('Terms acceptance failed:', error);
    res.status(500).json({ message: 'Could not record terms acceptance' });
  }
};
