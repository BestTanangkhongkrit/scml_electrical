const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const DEV_FALLBACK_SECRET = 'scml_jwt_secret_key_2024_electrical_safety';
const VAULT_PREFIX = 'v1:';
const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$/;

function isBcryptHash(value) {
  return typeof value === 'string' && BCRYPT_HASH_RE.test(value);
}

function getVaultSecretString() {
  const customVault = (process.env.PASSWORD_VAULT_SECRET || '').trim();
  if (customVault) return customVault;

  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!jwtSecret || jwtSecret === DEV_FALLBACK_SECRET || jwtSecret.length < 32) {
      throw new Error(
        'PASSWORD_VAULT_SECRET or a strong JWT_SECRET (at least 32 characters) is required in production.'
      );
    }
    return jwtSecret;
  }
  return jwtSecret || DEV_FALLBACK_SECRET;
}

function deriveVaultKey() {
  return crypto
    .createHash('sha256')
    .update(`scml-admin-password-vault-v1::${getVaultSecretString()}`)
    .digest();
}

/**
 * Encrypts a plaintext user password using AES-256-GCM so authorized Admins
 * can inspect employee passwords without weakening bcrypt authentication hashes.
 */
function encryptUserPassword(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length === 0) return '';
  if (isBcryptHash(plainPassword)) return '';

  const key = deriveVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainPassword, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${VAULT_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a stored AES-256-GCM password payload; returns null if missing or invalid.
 */
function decryptUserPassword(payload) {
  if (typeof payload !== 'string') return null;
  const trimmed = payload.trim();
  if (!trimmed || !trimmed.startsWith(VAULT_PREFIX)) return null;

  const parts = trimmed.slice(VAULT_PREFIX.length).split(':');
  if (parts.length !== 3) return null;

  try {
    const key = deriveVaultKey();
    const iv = Buffer.from(parts[0], 'base64');
    const authTag = Buffer.from(parts[1], 'base64');
    const encrypted = Buffer.from(parts[2], 'base64');
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Produces both the one-way bcrypt hash (for login verification) and the encrypted
 * vault value (for Admin inspection) from a plaintext password input.
 */
async function prepareUserPasswordWrite(passwordInput) {
  if (typeof passwordInput !== 'string' || passwordInput.length === 0) return {};
  if (isBcryptHash(passwordInput)) {
    return { password: passwordInput };
  }
  const salt = await bcrypt.genSalt(10);
  const password = await bcrypt.hash(passwordInput, salt);
  const encryptedPassword = encryptUserPassword(passwordInput);
  return { password, encryptedPassword };
}

module.exports = {
  isBcryptHash,
  encryptUserPassword,
  decryptUserPassword,
  prepareUserPasswordWrite
};
