import AdInquiry from '../models/AdInquiry.js';

const isValidWebUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const createAdInquiry = async (req, res) => {
  try {
    const { productName, description, destinationUrl, contactEmail } = req.body || {};
    const values = {
      productName: typeof productName === 'string' ? productName.trim() : '',
      description: typeof description === 'string' ? description.trim() : '',
      destinationUrl: typeof destinationUrl === 'string' ? destinationUrl.trim() : '',
      contactEmail: typeof contactEmail === 'string' ? contactEmail.trim().toLowerCase() : '',
    };

    if (!values.productName || values.productName.length > 100) {
      return res.status(400).json({ message: 'Product or brand name must be between 1 and 100 characters' });
    }
    if (!values.description || values.description.length > 2000) {
      return res.status(400).json({ message: 'Description must be between 1 and 2000 characters' });
    }
    if (!isValidWebUrl(values.destinationUrl) || values.destinationUrl.length > 2048) {
      return res.status(400).json({ message: 'Enter a valid product URL beginning with http:// or https://' });
    }
    if (!isValidEmail(values.contactEmail) || values.contactEmail.length > 254) {
      return res.status(400).json({ message: 'Enter a valid contact email address' });
    }

    const inquiry = await AdInquiry.create({ ...values, user: req.user._id });
    res.status(201).json({
      message: 'Your promotion request was sent to the admin team.',
      inquiry: { _id: inquiry._id, status: inquiry.status, createdAt: inquiry.createdAt },
    });
  } catch (error) {
    console.error('Ad inquiry submission failed:', error);
    res.status(500).json({ message: 'Could not submit your promotion request' });
  }
};
