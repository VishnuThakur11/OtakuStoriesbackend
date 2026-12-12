import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import type { StorageProvider } from '../models/MediaAsset.js';
import { AppError } from '../utils/asyncHandler.js';

const ALLOWED_EXTENSIONS = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov'],
]);

if (env.IS_CLOUDINARY_CONFIGURED) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface StoredImageResult {
  filename: string;
  url: string;
  provider: StorageProvider;
  publicId?: string;
}

/**
 * Shared upload adapter supporting both Cloudinary (images/videos) and local disk fallback.
 */
async function uploadMediaBuffer(
  file: Express.Multer.File,
  resourceType: 'image' | 'video'
): Promise<StoredImageResult> {
  if (env.IS_CLOUDINARY_CONFIGURED) {
    return new Promise<StoredImageResult>((resolve, reject) => {
      const folderBase = env.CLOUDINARY_FOLDER || 'otaku-story';
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: resourceType === 'video' ? `${folderBase}/videos` : folderBase,
          resource_type: resourceType,
        },
        (err, result) => {
          if (err || !result) {
            reject(
              new AppError(502, err?.message ?? 'Cloudinary upload failed')
            );
            return;
          }
          resolve({
            filename: result.public_id.split('/').pop() ?? file.originalname,
            url: result.secure_url,
            provider: 'cloudinary',
            publicId: result.public_id,
          });
        }
      );

      stream.end(file.buffer);
    });
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError(
      500,
      'Cloudinary credentials are not configured on the server'
    );
  }

  await fs.mkdir(env.UPLOAD_PATH, { recursive: true });
  const ext = ALLOWED_EXTENSIONS.get(file.mimetype) ?? path.extname(file.originalname);
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fullPath = path.join(env.UPLOAD_PATH, filename);

  await fs.writeFile(fullPath, file.buffer);

  return {
    filename,
    url: `${env.BACKEND_PUBLIC_URL}/uploads/${filename}`,
    provider: 'local',
  };
}

export async function uploadImageBuffer(file: Express.Multer.File): Promise<StoredImageResult> {
  return uploadMediaBuffer(file, 'image');
}

export async function uploadVideoBuffer(file: Express.Multer.File): Promise<StoredImageResult> {
  return uploadMediaBuffer(file, 'video');
}

/**
 * Removes a stored image or video from Cloudinary or local disk.
 */
export async function deleteStoredImage(params: {
  provider: StorageProvider;
  filename: string;
  publicId?: string;
  resourceType?: 'image' | 'video';
}): Promise<void> {
  if (params.provider === 'cloudinary' && params.publicId && env.IS_CLOUDINARY_CONFIGURED) {
    await cloudinary.uploader.destroy(params.publicId, {
      resource_type: params.resourceType ?? 'image',
    });
    return;
  }

  const safeName = path.basename(params.filename);
  const filePath = path.join(env.UPLOAD_PATH, safeName);
  await fs.unlink(filePath).catch(() => undefined);
}
