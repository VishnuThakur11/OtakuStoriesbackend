import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config();

const emptyToUndefined = (val: unknown) =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

const envSchema = z.object({
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(5001)),
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'test', 'production']).default('development')
  ),
  MONGODB_URI: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('mongodb://127.0.0.1:27017/otaku-story')
  ),
  JWT_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(8).default('otaku-story-dev-secret-change-in-production-32chars')
  ),
  JWT_EXPIRES_IN: z.preprocess(emptyToUndefined, z.string().default('7d')),
  FRONTEND_URL: z.preprocess(emptyToUndefined, z.string().min(1).default('http://localhost:3000')),
  BACKEND_PUBLIC_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:5001')
  ),
  UPLOAD_DIR: z.preprocess(emptyToUndefined, z.string().min(1).default('uploads')),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.preprocess(emptyToUndefined, z.string().default('otaku-story')),
  ADMIN_NAME: z.preprocess(emptyToUndefined, z.string().default('Story Admin')),
  ADMIN_EMAIL: z.preprocess(emptyToUndefined, z.string().email().default('admin@otakustory.local')),
  ADMIN_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(8).default('ChangeMe123!')),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const isPlaceholder = (val: string) =>
  !val || val.startsWith('your_') || val === 'changeme';

const allowedOrigins = parsed.data.FRONTEND_URL.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const env = {
  ...parsed.data,
  ALLOWED_ORIGINS: allowedOrigins,
  UPLOAD_PATH: path.resolve(process.cwd(), parsed.data.UPLOAD_DIR),
  IS_CLOUDINARY_CONFIGURED:
    parsed.data.NODE_ENV !== 'test' &&
    !isPlaceholder(parsed.data.CLOUDINARY_CLOUD_NAME) &&
    !isPlaceholder(parsed.data.CLOUDINARY_API_KEY) &&
    !isPlaceholder(parsed.data.CLOUDINARY_API_SECRET),
};
