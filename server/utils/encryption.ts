import crypto from 'crypto';

const IV_LENGTH = 16;

function getKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    console.warn('[Security] ENCRYPTION_KEY not set - using derived key from DATABASE_URL. Set ENCRYPTION_KEY for production!');
    const dbUrl = process.env.DATABASE_URL || 'fallback-key-do-not-use-in-prod';
    return crypto.createHash('sha256').update(dbUrl).digest().slice(0, 32);
  }
  return Buffer.from(key.padEnd(32, '0').slice(0, 32));
}

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', getKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

export function decrypt(encryptedText: string): string {
  const parts = encryptedText.split(':');
  if (parts.length !== 2) {
    return encryptedText;
  }
  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = parts[1];
  const decipher = crypto.createDecipheriv('aes-256-cbc', getKey(), iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function isEncrypted(text: string): boolean {
  const parts = text.split(':');
  return parts.length === 2 && parts[0].length === IV_LENGTH * 2;
}
