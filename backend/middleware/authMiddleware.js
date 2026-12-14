import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getTermsPolicy } from '../services/termsPolicy.js';

const authenticate = async (req, res) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const secret = process.env.JWT_SECRET || (
        process.env.NODE_ENV === 'production' ? null : 'chalchitra-local-development-secret'
      );
      if (!secret) throw new Error('JWT_SECRET must be configured in production');
      const decoded = jwt.verify(token, secret);
      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        res.status(401).json({ message: 'Account not found' });
        return false;
      }
      if (req.user.isSuspended || req.user.isDeactivated) {
        res.status(403).json({
          code: 'ACCOUNT_UNAVAILABLE',
          message: 'This account is suspended or deactivated.',
        });
        return false;
      }
      return true;
    } catch (error) {
      res.status(401).json({ message: 'Not authorized, token failed' });
      return false;
    }
  }
  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
    return false;
  }
};

export const protect = async (req, res, next) => {
  if (!(await authenticate(req, res))) return;
  try {
    const terms = await getTermsPolicy();
    if (req.user.termsVersion !== terms.version) {
      return res.status(403).json({
        code: 'TERMS_ACCEPTANCE_REQUIRED',
        message: 'Please review and accept the current terms to continue.',
      });
    }
    return next();
  } catch (error) {
    console.error('Terms acceptance check failed:', error);
    return res.status(500).json({ message: 'Could not verify the current terms' });
  }
};

export const protectForTermsAcceptance = async (req, res, next) => {
  if (await authenticate(req, res)) return next();
};