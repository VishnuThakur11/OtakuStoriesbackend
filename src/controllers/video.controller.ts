import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ExplanationVideo } from '../models/ExplanationVideo.js';
import { Novel } from '../models/Novel.js';
import { VideoComment } from '../models/VideoComment.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { isSafeMediaUrl, slugifyTitle } from '../utils/sanitize.js';
import { catalogCache } from '../utils/ttlCache.js';

const videoBodySchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(160),
  category: z
    .enum(['Story Recap', 'Character Lore', 'Worldbuilding', 'Series Guide'])
    .optional()
    .default('Story Recap'),
  description: z.string().trim().max(2000).optional().default(''),
  videoUrl: z
    .string()
    .trim()
    .refine(isSafeMediaUrl, 'Video URL must use http(s) or a valid relative path'),
  thumbnailUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || isSafeMediaUrl(v), 'Thumbnail URL must use http(s) or a valid relative path')
    .optional()
    .default(''),
  durationLabel: z.string().trim().max(24).optional().default('05:00'),
  novelId: z.string().trim().optional().default(''),
  seriesTitle: z.string().trim().max(140).optional().default(''),
  playlistName: z.string().trim().max(120).optional().default(''),
  episodeOrder: z.coerce.number().int().min(1).optional().default(1),
  status: z.enum(['draft', 'published']).optional().default('published'),
});

const videoUpdateSchema = videoBodySchema.partial();

const commentBodySchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(1500),
});

async function ensureUniqueVideoSlug(baseSlug: string, excludeId?: string): Promise<string> {
  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const existing = await ExplanationVideo.findOne({ slug: candidate }).select('_id');
    if (!existing || (excludeId && existing._id.toString() === excludeId)) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

export const listPublishedVideos = asyncHandler(async (req: Request, res: Response) => {
  const queryText = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 40) : '';
  const novelId = typeof req.query.novelId === 'string' ? req.query.novelId.trim() : '';
  const playlist = typeof req.query.playlist === 'string' ? req.query.playlist.trim().slice(0, 120) : '';
  const cacheKey = `videos:list:${category}:${novelId}:${playlist}:${queryText.toLowerCase()}`;

  const cached = catalogCache.get(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    res.json(cached);
    return;
  }

  const filter: Record<string, unknown> = { status: 'published' };
  if (category) filter.category = category;
  if (playlist) filter.playlistSlug = playlist.toLowerCase();
  if (novelId && mongoose.isValidObjectId(novelId)) filter.novelId = novelId;
  if (queryText) {
    const regex = new RegExp(queryText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { title: regex },
      { description: regex },
      { seriesTitle: regex },
      { playlistName: regex },
    ];
  }

  const videos = await ExplanationVideo.find(filter)
    .select('-likedBy')
    .sort({ createdAt: -1 })
    .lean();
  const payload = { videos };
  catalogCache.set(cacheKey, payload);
  res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
  res.json(payload);
});

export const listPlaylists = asyncHandler(async (_req: Request, res: Response) => {
  const playlists = await ExplanationVideo.aggregate([
    { $match: { status: 'published', playlistName: { $ne: '' } } },
    {
      $group: {
        _id: '$playlistSlug',
        playlistName: { $first: '$playlistName' },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1, playlistName: 1 } },
  ]);

  res.json({
    playlists: playlists.map((p) => ({
      slug: p._id as string,
      name: p.playlistName as string,
      count: p.count as number,
    })),
  });
});

export const listAllVideosAdmin = asyncHandler(async (_req: Request, res: Response) => {
  const videos = await ExplanationVideo.find().select('-likedBy').sort({ createdAt: -1 }).lean();
  res.json({ videos });
});

export const getVideoBySlug = asyncHandler(async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const isAdmin = req.user?.role === 'admin';
  const videoDoc = await ExplanationVideo.findOne({ slug }).lean();

  if (!videoDoc || (videoDoc.status !== 'published' && !isAdmin)) {
    throw new AppError(404, 'Explanation video not found');
  }

  // Increment view counter cleanly in background
  await ExplanationVideo.updateOne({ _id: videoDoc._id }, { $inc: { viewsCount: 1 } });

  const playlistFilter: Record<string, unknown> = { status: 'published' };
  let playlistTitle = 'Featured Explanations';
  if (videoDoc.playlistSlug) {
    playlistFilter.playlistSlug = videoDoc.playlistSlug;
    playlistTitle = videoDoc.playlistName || videoDoc.seriesTitle || 'Series Playlist';
  } else if (videoDoc.novelId) {
    playlistFilter.novelId = videoDoc.novelId;
    playlistTitle = `${videoDoc.seriesTitle} Playlist`;
  } else if (videoDoc.seriesTitle && videoDoc.seriesTitle !== 'Otaku Story Original') {
    playlistFilter.seriesTitle = videoDoc.seriesTitle;
    playlistTitle = `${videoDoc.seriesTitle} Playlist`;
  }

  const [playlistVideos, relatedVideos, comments, linkedNovel] = await Promise.all([
    ExplanationVideo.find(playlistFilter)
      .select('-likedBy')
      .sort({ episodeOrder: 1, createdAt: 1 })
      .limit(40)
      .lean(),
    ExplanationVideo.find({
      status: 'published',
      _id: { $ne: videoDoc._id },
    })
      .select('-likedBy')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    VideoComment.find({ videoId: videoDoc._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    videoDoc.novelId
      ? Novel.findById(videoDoc.novelId)
          .select('_id title slug coverImageUrl chapterCount format')
          .lean()
      : Promise.resolve(null),
  ]);

  const likedByStrings = (videoDoc.likedBy ?? []).map((id) => id.toString());
  const likedByCurrentUser = Boolean(
    req.user?.userId && likedByStrings.includes(req.user.userId)
  );
  const { likedBy: _omit, ...safeVideo } = videoDoc;

  res.json({
    video: {
      ...safeVideo,
      viewsCount: (safeVideo.viewsCount ?? 0) + 1,
      likesCount: likedByStrings.length,
      likedByCurrentUser,
    },
    playlistTitle,
    playlistVideos,
    relatedVideos,
    linkedNovel,
    comments,
  });
});

export const addVideoComment = asyncHandler(async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const parsed = commentBodySchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid comment', parsed.error.flatten());
  }

  const video = await ExplanationVideo.findOne({ slug }).select('_id status').lean();
  if (!video || (video.status !== 'published' && req.user?.role !== 'admin')) {
    throw new AppError(404, 'Video not found');
  }

  const comment = await VideoComment.create({
    videoId: video._id,
    userId: req.user!.userId,
    authorName: req.user!.name,
    authorRole: req.user!.role,
    body: parsed.data.body,
  });

  res.status(201).json({ comment });
});

export const deleteVideoComment = asyncHandler(async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const commentId = String(req.params.commentId);
  if (!mongoose.isValidObjectId(commentId)) {
    throw new AppError(400, 'Invalid comment ID');
  }

  const video = await ExplanationVideo.findOne({ slug }).select('_id').lean();
  if (!video) {
    throw new AppError(404, 'Video not found');
  }

  const comment = await VideoComment.findOne({ _id: commentId, videoId: video._id });
  if (!comment) {
    throw new AppError(404, 'Comment not found');
  }

  const isOwner = comment.userId.toString() === req.user!.userId;
  if (!isOwner && req.user!.role !== 'admin') {
    throw new AppError(403, 'You can only delete your own comments');
  }

  await comment.deleteOne();
  res.json({ ok: true });
});

export const toggleVideoLike = asyncHandler(async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  const video = await ExplanationVideo.findOne({ slug });
  if (!video || (video.status !== 'published' && req.user?.role !== 'admin')) {
    throw new AppError(404, 'Video not found');
  }

  const userId = req.user!.userId;
  const existingIdx = video.likedBy.findIndex((id) => id.toString() === userId);
  let liked = false;
  if (existingIdx >= 0) {
    video.likedBy.splice(existingIdx, 1);
    liked = false;
  } else {
    video.likedBy.push(new mongoose.Types.ObjectId(userId));
    liked = true;
  }

  await video.save();
  res.json({
    liked,
    likesCount: video.likedBy.length,
  });
});

export const createVideo = asyncHandler(async (req: Request, res: Response) => {
  const parsed = videoBodySchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid video metadata', parsed.error.flatten());
  }

  let linkedNovelId: mongoose.Types.ObjectId | undefined;
  let resolvedSeriesTitle = parsed.data.seriesTitle || 'Otaku Story Original';

  if (parsed.data.novelId && mongoose.isValidObjectId(parsed.data.novelId)) {
    const novel = await Novel.findById(parsed.data.novelId).select('_id title').lean();
    if (novel) {
      linkedNovelId = novel._id;
      if (!parsed.data.seriesTitle) {
        resolvedSeriesTitle = novel.title;
      }
    }
  }

  const playlistName =
    parsed.data.playlistName ||
    (resolvedSeriesTitle !== 'Otaku Story Original' ? `${resolvedSeriesTitle} Explained` : '');
  const playlistSlug = playlistName ? slugifyTitle(playlistName) : '';

  const baseSlug = slugifyTitle(parsed.data.title) || `video-${Date.now()}`;
  const slug = await ensureUniqueVideoSlug(baseSlug);

  const video = await ExplanationVideo.create({
    title: parsed.data.title,
    slug,
    category: parsed.data.category,
    description: parsed.data.description,
    videoUrl: parsed.data.videoUrl,
    thumbnailUrl: parsed.data.thumbnailUrl,
    durationLabel: parsed.data.durationLabel || '05:00',
    novelId: linkedNovelId,
    seriesTitle: resolvedSeriesTitle,
    playlistName,
    playlistSlug,
    episodeOrder: parsed.data.episodeOrder ?? 1,
    status: parsed.data.status,
    authorId: req.user!.userId,
    authorName: req.user!.name,
  });

  catalogCache.invalidatePrefix('videos:');
  res.status(201).json({ video });
});

export const updateVideo = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid video ID');
  }

  const parsed = videoUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid video update', parsed.error.flatten());
  }

  const video = await ExplanationVideo.findById(id);
  if (!video) {
    throw new AppError(404, 'Video not found');
  }

  if (parsed.data.title !== undefined && parsed.data.title !== video.title) {
    video.title = parsed.data.title;
    const baseSlug = slugifyTitle(parsed.data.title) || video.slug;
    video.slug = await ensureUniqueVideoSlug(baseSlug, video._id.toString());
  }
  if (parsed.data.category !== undefined) video.category = parsed.data.category;
  if (parsed.data.description !== undefined) video.description = parsed.data.description;
  if (parsed.data.videoUrl !== undefined) video.videoUrl = parsed.data.videoUrl;
  if (parsed.data.thumbnailUrl !== undefined) video.thumbnailUrl = parsed.data.thumbnailUrl;
  if (parsed.data.durationLabel !== undefined) video.durationLabel = parsed.data.durationLabel;
  if (parsed.data.novelId !== undefined) {
    if (!parsed.data.novelId) {
      video.novelId = undefined;
      video.seriesTitle = parsed.data.seriesTitle || 'Otaku Story Original';
    } else if (mongoose.isValidObjectId(parsed.data.novelId)) {
      const novel = await Novel.findById(parsed.data.novelId).select('_id title').lean();
      if (novel) {
        video.novelId = novel._id;
        video.seriesTitle = parsed.data.seriesTitle || novel.title;
      }
    }
  } else if (parsed.data.seriesTitle !== undefined) {
    video.seriesTitle = parsed.data.seriesTitle;
  }
  if (parsed.data.playlistName !== undefined) {
    video.playlistName = parsed.data.playlistName;
    video.playlistSlug = parsed.data.playlistName ? slugifyTitle(parsed.data.playlistName) : '';
  }
  if (parsed.data.episodeOrder !== undefined) video.episodeOrder = parsed.data.episodeOrder;
  if (parsed.data.status !== undefined) video.status = parsed.data.status;

  await video.save();
  catalogCache.invalidatePrefix('videos:');
  res.json({ video });
});

export const deleteVideo = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid video ID');
  }

  const deleted = await ExplanationVideo.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError(404, 'Video not found');
  }

  await VideoComment.deleteMany({ videoId: deleted._id });
  catalogCache.invalidatePrefix('videos:');
  res.json({ ok: true });
});
