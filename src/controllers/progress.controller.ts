import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ReadingProgress } from '../models/ReadingProgress.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';

const progressSchema = z.object({
  currentChapterNumber: z.coerce.number().int().min(1),
  currentPage: z.coerce.number().int().min(1).default(1),
  scrollPercent: z.coerce.number().min(0).max(100).default(0),
});

const bookmarkSchema = z.object({
  chapterNumber: z.coerce.number().int().min(1),
  pageNumber: z.coerce.number().int().min(1),
  label: z.string().trim().min(1).max(120).default('Bookmark'),
});

export const listProgress = asyncHandler(async (req: Request, res: Response) => {
  const items = await ReadingProgress.find({ userId: req.user!.userId })
    .populate('novelId', 'title slug coverImageUrl authorName chapterCount status')
    .sort({ updatedAt: -1 })
    .lean();

  res.json({ progress: items });
});

export const getProgressForNovel = asyncHandler(async (req: Request, res: Response) => {
  const { novelId } = req.params;
  if (!mongoose.isValidObjectId(novelId)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const progress = await ReadingProgress.findOne({
    userId: req.user!.userId,
    novelId,
  }).lean();

  res.json({ progress });
});

export const upsertProgress = asyncHandler(async (req: Request, res: Response) => {
  const { novelId } = req.params;
  if (!mongoose.isValidObjectId(novelId)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const data = progressSchema.parse(req.body);

  const progress = await ReadingProgress.findOneAndUpdate(
    { userId: req.user!.userId, novelId },
    {
      $set: {
        currentChapterNumber: data.currentChapterNumber,
        currentPage: data.currentPage,
        scrollPercent: data.scrollPercent,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  res.json({ progress });
});

export const addBookmark = asyncHandler(async (req: Request, res: Response) => {
  const { novelId } = req.params;
  if (!mongoose.isValidObjectId(novelId)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const data = bookmarkSchema.parse(req.body);

  const existing = await ReadingProgress.findOne({ userId: req.user!.userId, novelId })
    .select('bookmarks')
    .lean();
  if (existing && existing.bookmarks.length >= 50) {
    throw new AppError(400, 'Maximum of 50 bookmarks per novel reached');
  }

  const progress = await ReadingProgress.findOneAndUpdate(
    { userId: req.user!.userId, novelId },
    {
      $push: {
        bookmarks: {
          chapterNumber: data.chapterNumber,
          pageNumber: data.pageNumber,
          label: data.label,
          createdAt: new Date(),
        },
      },
      $setOnInsert: {
        currentChapterNumber: data.chapterNumber,
        currentPage: data.pageNumber,
        scrollPercent: 0,
      },
    },
    { new: true, upsert: true }
  );

  res.status(201).json({ progress });
});

export const removeBookmark = asyncHandler(async (req: Request, res: Response) => {
  const { novelId, bookmarkId } = req.params;
  if (!mongoose.isValidObjectId(novelId) || !mongoose.isValidObjectId(bookmarkId)) {
    throw new AppError(400, 'Invalid ID');
  }

  const progress = await ReadingProgress.findOneAndUpdate(
    { userId: req.user!.userId, novelId },
    { $pull: { bookmarks: { _id: bookmarkId } } },
    { new: true }
  );

  if (!progress) {
    throw new AppError(404, 'Reading progress not found');
  }

  res.json({ progress });
});
