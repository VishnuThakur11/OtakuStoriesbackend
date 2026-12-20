import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { hasValidMediaSignature } from '../middleware/upload.js';
import { MediaAsset } from '../models/MediaAsset.js';
import {
  deleteStoredImage,
  uploadImageBuffer,
  uploadVideoBuffer,
} from '../services/storage.service.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(400, 'No image file provided');
  }
  if (!hasValidMediaSignature(req.file.buffer, req.file.mimetype)) {
    throw new AppError(400, 'Invalid or corrupted image file signature');
  }

  const novelId =
    typeof req.body?.novelId === 'string' && mongoose.isValidObjectId(req.body.novelId)
      ? new mongoose.Types.ObjectId(req.body.novelId)
      : undefined;

  const stored = await uploadImageBuffer(req.file);

  const asset = await MediaAsset.create({
    filename: stored.filename,
    originalName: req.file.originalname,
    url: stored.url,
    provider: stored.provider,
    publicId: stored.publicId,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    novelId,
    uploadedBy: req.user!.userId,
  });

  res.status(201).json({
    asset,
    storageProvider: stored.provider,
  });
});

export const uploadVideo = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(400, 'No video file provided');
  }
  if (!hasValidMediaSignature(req.file.buffer, req.file.mimetype)) {
    throw new AppError(400, 'Invalid or corrupted video file signature');
  }

  const novelId =
    typeof req.body?.novelId === 'string' && mongoose.isValidObjectId(req.body.novelId)
      ? new mongoose.Types.ObjectId(req.body.novelId)
      : undefined;

  const stored = await uploadVideoBuffer(req.file);

  const asset = await MediaAsset.create({
    filename: stored.filename,
    originalName: req.file.originalname,
    url: stored.url,
    provider: stored.provider,
    publicId: stored.publicId,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    novelId,
    uploadedBy: req.user!.userId,
  });

  res.status(201).json({
    asset,
    storageProvider: stored.provider,
  });
});

export const listMediaAdmin = asyncHandler(async (req: Request, res: Response) => {
  const novelId = typeof req.query.novelId === 'string' ? req.query.novelId : '';
  const filter: Record<string, unknown> = {};
  if (novelId && mongoose.isValidObjectId(novelId)) {
    filter.novelId = novelId;
  }

  const assets = await MediaAsset.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  res.json({
    assets,
    storageProvider: env.IS_CLOUDINARY_CONFIGURED ? 'cloudinary' : 'local',
  });
});

export const deleteMedia = asyncHandler(async (req: Request, res: Response) => {
  const assetId = String(req.params.assetId);
  if (!mongoose.isValidObjectId(assetId)) {
    throw new AppError(400, 'Invalid asset ID');
  }

  const asset = await MediaAsset.findByIdAndDelete(assetId);
  if (!asset) {
    throw new AppError(404, 'Media asset not found');
  }

  await deleteStoredImage({
    provider: asset.provider,
    filename: asset.filename,
    publicId: asset.publicId,
    resourceType: asset.mimeType.startsWith('video/') ? 'video' : 'image',
  });

  res.json({ ok: true });
});
