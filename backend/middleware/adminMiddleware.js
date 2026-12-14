import { isAdminUser } from '../config/admin.js';

export const adminOnly = (req, res, next) => {
  if (!isAdminUser(req.user)) {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
};
