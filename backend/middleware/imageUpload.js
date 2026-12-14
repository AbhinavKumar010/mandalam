import { profileImageUpload, upload } from '../config/cloudinary.js';

const handleUpload = (uploader, fieldName) => (req, res, next) => {
  uploader.single(fieldName)(req, res, (error) => {
    if (!error) return next();

    console.error('Image upload failed:', error);
    const statusCode = error.code === 'LIMIT_FILE_SIZE'
      ? 413
      : error.name === 'MulterError' || error.name === 'Error' ? 400 : 500;
    return res.status(statusCode).json({ message: error.message || 'Media upload failed' });
  });
};

export const uploadMedia = (fieldName) => handleUpload(upload, fieldName);

export const uploadProfileImage = (fieldName) => handleUpload(profileImageUpload, fieldName);