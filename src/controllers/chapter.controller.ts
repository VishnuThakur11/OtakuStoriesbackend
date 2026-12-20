import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Chapter } from '../models/Chapter.js';
import { Novel } from '../models/Novel.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { countWordsFromHtml, isSafeMediaUrl, sanitizeChapterHtml } from '../utils/sanitize.js';
import { catalogCache } from '../utils/ttlCache.js';

const safeAssetUrl = z
  .string()
  .trim()
  .refine(isSafeMediaUrl, 'Media URL must use http(s) or a valid relative path');

const illustrationSchema = z.object({
  imageUrl: safeAssetUrl,
  caption: z.string().trim().max(240).optional().default(''),
  placement: z.enum(['chapter-start', 'chapter-end']).default('chapter-start'),
});

const createChapterSchema = z.object({
  title: z.string().trim().min(1, 'Chapter title is required').max(180),
  content: z.string().default('<p></p>'),
  comicPages: z.array(safeAssetUrl).max(150).optional().default([]),
  chapterNumber: z.coerce.number().int().min(1).optional(),
  illustrations: z.array(illustrationSchema).max(12).optional().default([]),
  status: z.enum(['draft', 'published']).optional().default('draft'),
});

const updateChapterSchema = createChapterSchema.partial();

const reorderSchema = z.object({
  orderedChapterIds: z.array(z.string().min(1)).min(1),
});

async function syncPublishedChapterCount(novelId: mongoose.Types.ObjectId): Promise<void> {
  const publishedCount = await Chapter.countDocuments({
    novelId,
    status: 'published',
  });
  await Novel.findByIdAndUpdate(novelId, { chapterCount: publishedCount });
  catalogCache.invalidatePrefix('novels:');
}

export const getChapterByNumber = asyncHandler(async (req: Request, res: Response) => {
  const { novelId, chapterNumber } = req.params;
  const parsedNumber = Number(chapterNumber);
  if (!Number.isInteger(parsedNumber) || parsedNumber < 1) {
    throw new AppError(400, 'Invalid chapter number');
  }

  const isAdmin = req.user?.role === 'admin';
  const novel = mongoose.isValidObjectId(novelId)
    ? await Novel.findById(novelId).lean()
    : await Novel.findOne({ slug: novelId }).lean();

  if (!novel || (novel.status !== 'published' && !isAdmin)) {
    throw new AppError(404, 'Novel not found');
  }

  const chapterFilter: Record<string, unknown> = {
    novelId: novel._id,
    chapterNumber: parsedNumber,
  };
  if (!isAdmin) {
    chapterFilter.status = 'published';
  }

  const chapter = await Chapter.findOne(chapterFilter).lean();
  if (!chapter) {
    throw new AppError(404, 'Chapter not found');
  }

  const navFilter: Record<string, unknown> = { novelId: novel._id };
  if (!isAdmin) {
    navFilter.status = 'published';
  }

  const allChapters = await Chapter.find(navFilter)
    .select('chapterNumber title status')
    .sort({ chapterNumber: 1 })
    .lean();

  const currentIdx = allChapters.findIndex((c) => c.chapterNumber === parsedNumber);
  const prevChapterNumber = currentIdx > 0 ? allChapters[currentIdx - 1].chapterNumber : null;
  const nextChapterNumber =
    currentIdx >= 0 && currentIdx < allChapters.length - 1
      ? allChapters[currentIdx + 1].chapterNumber
      : null;

  res.json({
    novel,
    chapter,
    toc: allChapters,
    navigation: {
      prevChapterNumber,
      nextChapterNumber,
      totalChapters: allChapters.length,
    },
  });
});

export const createChapter = asyncHandler(async (req: Request, res: Response) => {
  const { novelId } = req.params;
  if (!mongoose.isValidObjectId(novelId)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const novel = await Novel.findById(novelId);
  if (!novel) {
    throw new AppError(404, 'Novel not found');
  }

  const data = createChapterSchema.parse(req.body);
  const sanitizedContent = sanitizeChapterHtml(data.content);
  const wordCount = countWordsFromHtml(sanitizedContent);

  let nextNumber = data.chapterNumber;
  if (!nextNumber) {
    const lastChapter = await Chapter.findOne({ novelId: novel._id })
      .sort({ chapterNumber: -1 })
      .select('chapterNumber')
      .lean();
    nextNumber = lastChapter ? lastChapter.chapterNumber + 1 : 1;
  }

  const chapter = await Chapter.create({
    novelId: novel._id,
    chapterNumber: nextNumber,
    title: data.title,
    content: sanitizedContent,
    comicPages: data.comicPages,
    illustrations: data.illustrations,
    status: data.status,
    wordCount,
  });

  await syncPublishedChapterCount(novel._id);
  res.status(201).json({ chapter });
});

export const updateChapter = asyncHandler(async (req: Request, res: Response) => {
  const { novelId, chapterId } = req.params;
  if (!mongoose.isValidObjectId(novelId) || !mongoose.isValidObjectId(chapterId)) {
    throw new AppError(400, 'Invalid novel or chapter ID');
  }

  const data = updateChapterSchema.parse(req.body);
  const chapter = await Chapter.findOne({ _id: chapterId, novelId });
  if (!chapter) {
    throw new AppError(404, 'Chapter not found');
  }

  if (data.title !== undefined) chapter.title = data.title;
  if (data.content !== undefined) {
    chapter.content = sanitizeChapterHtml(data.content);
    chapter.wordCount = countWordsFromHtml(chapter.content);
  }
  if (data.comicPages !== undefined) chapter.comicPages = data.comicPages;
  if (data.illustrations !== undefined) chapter.illustrations = data.illustrations;
  if (data.status !== undefined) chapter.status = data.status;
  if (data.chapterNumber !== undefined) chapter.chapterNumber = data.chapterNumber;

  await chapter.save();
  await syncPublishedChapterCount(chapter.novelId);

  res.json({ chapter });
});

export const reorderChapters = asyncHandler(async (req: Request, res: Response) => {
  const novelId = String(req.params.novelId);
  if (!mongoose.isValidObjectId(novelId)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const { orderedChapterIds } = reorderSchema.parse(req.body);
  const existingChapters = await Chapter.find({ novelId }).select('_id').lean();
  const existingSet = new Set(existingChapters.map((c) => c._id.toString()));

  if (
    orderedChapterIds.length !== existingChapters.length ||
    orderedChapterIds.some((id) => !existingSet.has(id))
  ) {
    throw new AppError(400, 'orderedChapterIds must include every chapter of this novel');
  }

  // Two-phase bulk write prevents temporary unique-index collisions on (novelId, chapterNumber).
  const novelObjectId = new mongoose.Types.ObjectId(novelId);
  const offsetOps = orderedChapterIds.map((id, idx) => ({
    updateOne: {
      filter: { _id: new mongoose.Types.ObjectId(id), novelId: novelObjectId },
      update: { $set: { chapterNumber: 100000 + idx + 1 } },
    },
  }));
  const finalOps = orderedChapterIds.map((id, idx) => ({
    updateOne: {
      filter: { _id: new mongoose.Types.ObjectId(id), novelId: novelObjectId },
      update: { $set: { chapterNumber: idx + 1 } },
    },
  }));

  await Chapter.bulkWrite(offsetOps);
  await Chapter.bulkWrite(finalOps);

  const chapters = await Chapter.find({ novelId }).sort({ chapterNumber: 1 }).lean();
  res.json({ chapters });
});

export const deleteChapter = asyncHandler(async (req: Request, res: Response) => {
  const { novelId, chapterId } = req.params;
  if (!mongoose.isValidObjectId(novelId) || !mongoose.isValidObjectId(chapterId)) {
    throw new AppError(400, 'Invalid novel or chapter ID');
  }

  const deleted = await Chapter.findOneAndDelete({ _id: chapterId, novelId });
  if (!deleted) {
    throw new AppError(404, 'Chapter not found');
  }

  const remaining = await Chapter.find({ novelId }).sort({ chapterNumber: 1 });
  for (let i = 0; i < remaining.length; i += 1) {
    if (remaining[i].chapterNumber !== i + 1) {
      remaining[i].chapterNumber = i + 1;
      await remaining[i].save();
    }
  }

  await syncPublishedChapterCount(deleted.novelId);
  res.json({ ok: true });
});
