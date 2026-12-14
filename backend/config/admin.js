const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

const adminEmails = () => (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(normalizeEmail)
  .filter(Boolean);

export const isSuperAdminUser = (user) => {
  const email = normalizeEmail(user?.email);
  const superAdminEmail = normalizeEmail(process.env.SUPER_ADMIN_EMAIL);
  return Boolean(email && superAdminEmail && email === superAdminEmail);
};

export const isAdminUser = (user) => {
  const email = normalizeEmail(user?.email);
  return Boolean(email && (isSuperAdminUser(user) || adminEmails().includes(email)));
};
