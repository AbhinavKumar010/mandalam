import multer from 'multer';
import {
  profileImageUpload,
  UnsupportedMediaTypeError,
  upload,
} from '../config/cloudinary.js';

const handleUpload = (uploader, fieldName) => (req, res, next) => {
  uploader.single(fieldName)(req, res, (error) => {
    if (!error) return next();

    console.error('Media upload failed:', error);
    console.error('Cloudinary details:', {
      message: error.message,
      http_code: error.http_code,
      name: error.name,
      response: error.response?.body,
      storageErrors: error.storageErrors,
    });

    const statusCode =
      error.code === 'LIMIT_FILE_SIZE'
        ? 413
        : error instanceof multer.MulterError ||
            error instanceof UnsupportedMediaTypeError
          ? 400
          : 502;

    return res
      .status(statusCode)
      .json({ message: error.message || 'Media upload failed' });
  });
};

export const uploadMedia = (fieldName) => handleUpload(upload, fieldName);

export const uploadProfileImage = (fieldName) =>
  handleUpload(profileImageUpload, fieldName);

const chatMediaUpload = multer({
  storage: upload.storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'audio/aac',
      'audio/mp4',
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
      'audio/webm',
      'audio/x-wav',
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new UnsupportedMediaTypeError(
          'Choose a JPG, PNG, or WebP image or a supported audio recording.'
        )
      );
    }

    callback(null, true);
  },
});

export const uploadChatMedia = (fieldName) =>
  handleUpload(chatMediaUpload, fieldName);