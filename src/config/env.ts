import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config();

const cleanString = (val: unknown) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed === '' ? undefined : trimmed;
};

const envWarnings: string[] = [];

function parseField<T>(name: string, schema: z.ZodType<T>, raw: unknown, fallback: T): T {
  const cleaned = cleanString(raw);
  if (cleaned === undefined) return fallback;
  const result = schema.safeParse(cleaned);
  if (result.success) return result.data;
  envWarnings.push(name);
  return fallback;
}

const PORT = parseField('PORT', z.coerce.number().int().positive(), process.env.PORT, 5001);
const NODE_ENV = parseField(
  'NODE_ENV',
  z.enum(['development', 'test', 'production']),
  typeof process.env.NODE_ENV === 'string' ? process.env.NODE_ENV.toLowerCase() : undefined,
  'development'
);
const MONGODB_URI = parseField(
  'MONGODB_URI',
  z.string().min(1),
  process.env.MONGODB_URI,
  'mongodb://127.0.0.1:27017/otaku-story'
);
const JWT_SECRET = parseField(
  'JWT_SECRET',
  z.string().min(8),
  process.env.JWT_SECRET,
  'otaku-story-dev-secret-change-in-production-32chars'
);
const JWT_EXPIRES_IN = parseField(
  'JWT_EXPIRES_IN',
  z.string().min(1),
  process.env.JWT_EXPIRES_IN,
  '7d'
);
const FRONTEND_URL = parseField(
  'FRONTEND_URL',
  z.string().min(1),
  process.env.FRONTEND_URL,
  'http://localhost:3000'
);
const BACKEND_PUBLIC_URL = parseField(
  'BACKEND_PUBLIC_URL',
  z.string().url(),
  process.env.BACKEND_PUBLIC_URL,
  'http://localhost:5001'
);
const UPLOAD_DIR = parseField('UPLOAD_DIR', z.string().min(1), process.env.UPLOAD_DIR, 'uploads');
const CLOUDINARY_CLOUD_NAME = cleanString(process.env.CLOUDINARY_CLOUD_NAME) ?? '';
const CLOUDINARY_API_KEY = cleanString(process.env.CLOUDINARY_API_KEY) ?? '';
const CLOUDINARY_API_SECRET = cleanString(process.env.CLOUDINARY_API_SECRET) ?? '';
const CLOUDINARY_FOLDER = cleanString(process.env.CLOUDINARY_FOLDER) ?? 'otaku-story';
const ADMIN_NAME = cleanString(process.env.ADMIN_NAME) ?? 'Story Admin';
const ADMIN_EMAIL = parseField(
  'ADMIN_EMAIL',
  z.string().email(),
  process.env.ADMIN_EMAIL,
  'admin@otakustory.local'
);
const ADMIN_PASSWORD = parseField(
  'ADMIN_PASSWORD',
  z.string().min(8),
  process.env.ADMIN_PASSWORD,
  'ChangeMe123!'
);

if (envWarnings.length > 0) {
  console.warn('Environment fields fell back to defaults:', envWarnings);
}

const isPlaceholder = (val: string) =>
  !val || val.startsWith('your_') || val === 'changeme';

const allowedOrigins = FRONTEND_URL.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const env = {
  PORT,
  NODE_ENV,
  MONGODB_URI,
  JWT_SECRET,
  JWT_EXPIRES_IN,
  FRONTEND_URL,
  BACKEND_PUBLIC_URL,
  UPLOAD_DIR,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET,
  CLOUDINARY_FOLDER,
  ADMIN_NAME,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  ENV_WARNINGS: envWarnings,
  ALLOWED_ORIGINS: allowedOrigins,
  UPLOAD_PATH: path.resolve(process.cwd(), UPLOAD_DIR),
  IS_CLOUDINARY_CONFIGURED:
    NODE_ENV !== 'test' &&
    !isPlaceholder(CLOUDINARY_CLOUD_NAME) &&
    !isPlaceholder(CLOUDINARY_API_KEY) &&
    !isPlaceholder(CLOUDINARY_API_SECRET),
};
