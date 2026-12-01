export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === 'production';
  const isPlaceholder = !secret || secret.startsWith('change_this_') || secret.length < 32;

  if (isProd && isPlaceholder) {
    throw new Error(
      'FATAL: JWT_SECRET must be set to a strong random string (>= 32 chars) in NODE_ENV=production.',
    );
  }
  return secret || 'super_secret_rodic_grievance_key_2026';
}
