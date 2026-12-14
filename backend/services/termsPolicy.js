import { randomUUID } from 'node:crypto';
import TermsPolicy from '../models/TermsPolicy.js';

export const DEFAULT_TERMS_VERSION = '2026-12-14';
export const DEFAULT_TERMS_CONTENT = [
  'These terms explain the basic rules for using Chalchitra. By creating an account, you agree to follow them.',
  'Using Chalchitra\nKeep your account information accurate, protect your sign-in details, and use the service lawfully. You must be old enough to use the service under the laws that apply to you.',
  'Content you share\nYou keep ownership of the photos, videos, captions, and comments you create. You give Chalchitra permission to store, display, and deliver that content only as needed to operate the service and its features.',
  'Respect and safety\nDo not post unlawful, threatening, harassing, hateful, exploitative, or otherwise abusive material. Do not impersonate others, violate their privacy, or upload content you do not have the right to share.',
  'Reports and moderation\nYou can report posts, profiles, and comments. Administrators may review reports and remove content or restrict accounts that violate these terms. Account restrictions may be appealed by contacting the service operator.',
  'Your content and account\nYou may stop using the service at any time. Account deactivation hides your account while records are retained for recovery and operational integrity. A future permanent deletion process will describe what data is removed and what must be retained.',
  'Service availability\nFeatures may change, be interrupted, or be discontinued. Chalchitra is provided as available; do not rely on it as the sole copy of your content.',
  'Starter terms for this project; obtain qualified legal review before launching to the public.',
].join('\n\n');

const DEFAULT_TERMS = {
  key: 'current',
  version: DEFAULT_TERMS_VERSION,
  content: DEFAULT_TERMS_CONTENT,
  effectiveAt: new Date('2026-12-14T00:00:00.000Z'),
};

let cachedTerms;
let cacheExpiresAt = 0;
const CACHE_DURATION_MS = 10000;

export const getTermsPolicy = async () => {
  if (cachedTerms && Date.now() < cacheExpiresAt) return cachedTerms;

  const storedTerms = await TermsPolicy.findOne({ key: 'current' }).lean();
  cachedTerms = storedTerms || DEFAULT_TERMS;
  cacheExpiresAt = Date.now() + CACHE_DURATION_MS;
  return cachedTerms;
};

export const publishTermsPolicy = async (content) => {
  const currentTerms = await getTermsPolicy();
  if (currentTerms.content === content) return currentTerms;

  const effectiveAt = new Date();
  const terms = await TermsPolicy.findOneAndUpdate(
    { key: 'current' },
    {
      $set: {
        content,
        version: randomUUID(),
        effectiveAt,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();

  cachedTerms = terms;
  cacheExpiresAt = Date.now() + CACHE_DURATION_MS;
  return terms;
};
