import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Chapter } from '../models/Chapter.js';
import { Novel } from '../models/Novel.js';
import { ReadingProgress } from '../models/ReadingProgress.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { isSafeMediaUrl, slugifyTitle } from '../utils/sanitize.js';
import { catalogCache } from '../utils/ttlCache.js';

const safeOptionalUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || isSafeMediaUrl(v), 'URL must use http(s) or a valid relative path')
  .optional()
  .default('');

const characterSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(80),
  avatarUrl: safeOptionalUrl,
});

const novelBodySchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(160),
  subtitle: z.string().trim().max(200).optional().default(''),
  synopsis: z.string().trim().min(10, 'Synopsis must be at least 10 characters').max(3000),
  coverImageUrl: safeOptionalUrl,
  format: z.enum(['light-novel', 'comic']).optional().default('light-novel'),
  genres: z.array(z.string().trim().min(1).max(40)).max(8).optional().default([]),
  characters: z.array(characterSchema).max(10).optional().default([]),
  status: z.enum(['draft', 'published']).optional().default('draft'),
});

const novelUpdateSchema = novelBodySchema.partial();

async function ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const existing = await Novel.findOne({ slug: candidate }).select('_id');
    if (!existing || (excludeId && existing._id.toString() === excludeId)) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

export const listPublishedNovels = asyncHandler(async (req: Request, res: Response) => {
  const queryText = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const genre = typeof req.query.genre === 'string' ? req.query.genre.trim().slice(0, 40) : '';
  const cacheKey = `novels:list:${genre}:${queryText.toLowerCase()}`;

  const cached = catalogCache.get(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    res.json(cached);
    return;
  }

  const filter: Record<string, unknown> = { status: 'published' };
  if (genre) {
    filter.genres = genre;
  }
  if (queryText) {
    const regex = new RegExp(queryText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { synopsis: regex }, { authorName: regex }];
  }

  const novels = await Novel.find(filter)
    .select('_id title slug subtitle synopsis coverImageUrl format genres authorId authorName chapterCount status createdAt updatedAt')
    .sort({ updatedAt: -1 })
    .lean();

  const payload = { novels };
  catalogCache.set(cacheKey, payload);
  res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
  res.json(payload);
});

export const listAllNovelsAdmin = asyncHandler(async (_req: Request, res: Response) => {
  const novels = await Novel.find().sort({ updatedAt: -1 }).lean();
  res.json({ novels });
});

export const getNovelBySlug = asyncHandler(async (req: Request, res: Response) => {
  const slug = req.params.slug;
  const isAdmin = req.user?.role === 'admin';

  const novel = await Novel.findOne({ slug }).lean();
  if (!novel) {
    throw new AppError(404, 'Novel not found');
  }

  if (novel.status !== 'published' && !isAdmin) {
    throw new AppError(404, 'Novel not found');
  }

  const chapterFilter: Record<string, unknown> = { novelId: novel._id };
  if (!isAdmin) {
    chapterFilter.status = 'published';
  }

  const chapters = await Chapter.find(chapterFilter)
    .select('_id chapterNumber title status wordCount illustrations createdAt updatedAt')
    .sort({ chapterNumber: 1 })
    .lean();

  res.json({ novel, chapters });
});

export const getNovelByIdAdmin = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const novel = await Novel.findById(id).lean();
  if (!novel) {
    throw new AppError(404, 'Novel not found');
  }

  const chapters = await Chapter.find({ novelId: novel._id })
    .sort({ chapterNumber: 1 })
    .lean();

  res.json({ novel, chapters });
});

export const createNovel = asyncHandler(async (req: Request, res: Response) => {
  const data = novelBodySchema.parse(req.body);
  const slug = await ensureUniqueSlug(slugifyTitle(data.title));

  const novel = await Novel.create({
    ...data,
    slug,
    authorId: req.user!.userId,
    authorName: req.user!.name,
    chapterCount: 0,
  });

  catalogCache.invalidatePrefix('novels:');
  res.status(201).json({ novel });
});

export const updateNovel = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const data = novelUpdateSchema.parse(req.body);
  const novel = await Novel.findById(id);
  if (!novel) {
    throw new AppError(404, 'Novel not found');
  }

  if (data.title && data.title !== novel.title) {
    novel.slug = await ensureUniqueSlug(slugifyTitle(data.title), novel._id.toString());
  }

  Object.assign(novel, data);
  await novel.save();

  catalogCache.invalidatePrefix('novels:');
  res.json({ novel });
});

export const deleteNovel = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid novel ID');
  }

  const novel = await Novel.findByIdAndDelete(id);
  if (!novel) {
    throw new AppError(404, 'Novel not found');
  }

  await Promise.all([
    Chapter.deleteMany({ novelId: novel._id }),
    ReadingProgress.deleteMany({ novelId: novel._id }),
  ]);

  catalogCache.invalidatePrefix('novels:');
  res.json({ ok: true });
});
