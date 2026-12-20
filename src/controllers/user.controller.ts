import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ReadingProgress } from '../models/ReadingProgress.js';
import { User } from '../models/User.js';
import { VideoComment } from '../models/VideoComment.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['admin', 'watcher']).default('watcher'),
});

const updateUserSchema = z.object({
  role: z.enum(['admin', 'watcher']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

/**
 * Lists all registered users (newest first) with aggregate counts and reading activity
 * for the admin user management dashboard.
 */
export const listUsersAdmin = asyncHandler(async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const role = typeof req.query.role === 'string' ? req.query.role : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';

  const filter: Record<string, unknown> = {};
  if (role === 'admin' || role === 'watcher') {
    filter.role = role;
  }
  if (status === 'active' || status === 'suspended') {
    filter.status = status;
  }
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [users, progressCounts, totalUsers, newLast7Days, watchersCount, adminsCount, suspendedCount] =
    await Promise.all([
      User.find(filter)
        .select('name email role status lastLoginAt createdAt')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      ReadingProgress.aggregate<{ _id: mongoose.Types.ObjectId; booksStarted: number }>([
        { $group: { _id: '$userId', booksStarted: { $sum: 1 } } },
      ]),
      User.countDocuments(),
      User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      User.countDocuments({ role: 'watcher' }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ status: 'suspended' }),
    ]);

  const booksMap = new Map<string, number>();
  for (const row of progressCounts) {
    booksMap.set(row._id.toString(), row.booksStarted);
  }

  const enrichedUsers = users.map((u) => ({
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status ?? 'active',
    lastLoginAt: u.lastLoginAt ?? null,
    createdAt: u.createdAt,
    isNew: u.createdAt >= sevenDaysAgo,
    booksStarted: booksMap.get(u._id.toString()) ?? 0,
  }));

  res.json({
    users: enrichedUsers,
    stats: {
      totalUsers,
      newLast7Days,
      watchersCount,
      adminsCount,
      suspendedCount,
    },
  });
});

export const createUserAdmin = asyncHandler(async (req: Request, res: Response) => {
  const data = createUserSchema.parse(req.body);

  const existing = await User.findOne({ email: data.email }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const created = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    role: data.role,
    status: 'active',
  });

  res.status(201).json({
    user: {
      id: created._id.toString(),
      name: created.name,
      email: created.email,
      role: created.role,
      status: created.status,
      lastLoginAt: null,
      createdAt: created.createdAt,
      isNew: true,
      booksStarted: 0,
    },
  });
});

export const updateUserAdmin = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid user ID');
  }

  const data = updateUserSchema.parse(req.body);
  if (id === req.user!.userId) {
    if (data.status === 'suspended' || data.role === 'watcher') {
      throw new AppError(400, 'You cannot demote or suspend your own admin account');
    }
  }

  const target = await User.findById(id).select('role status').lean();
  if (!target) {
    throw new AppError(404, 'User not found');
  }

  if (
    target.role === 'admin' &&
    target.status !== 'suspended' &&
    (data.status === 'suspended' || data.role === 'watcher')
  ) {
    const activeAdmins = await User.countDocuments({
      role: 'admin',
      status: { $ne: 'suspended' },
    });
    if (activeAdmins <= 1) {
      throw new AppError(400, 'At least one active administrator account must remain');
    }
  }

  const user = await User.findByIdAndUpdate(id, { $set: data }, { new: true })
    .select('name email role status lastLoginAt createdAt')
    .lean();

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status ?? 'active',
      lastLoginAt: user.lastLoginAt ?? null,
      createdAt: user.createdAt,
    },
  });
});

export const deleteUserAdmin = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'Invalid user ID');
  }

  if (id === req.user!.userId) {
    throw new AppError(400, 'You cannot delete your own active admin account');
  }

  const target = await User.findById(id).select('role status').lean();
  if (!target) {
    throw new AppError(404, 'User not found');
  }

  if (target.role === 'admin' && target.status !== 'suspended') {
    const activeAdmins = await User.countDocuments({
      role: 'admin',
      status: { $ne: 'suspended' },
    });
    if (activeAdmins <= 1) {
      throw new AppError(400, 'Cannot delete the last active administrator account');
    }
  }

  const deleted = await User.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError(404, 'User not found');
  }

  await Promise.all([
    ReadingProgress.deleteMany({ userId: deleted._id }),
    VideoComment.deleteMany({ userId: deleted._id }),
  ]);
  res.json({ ok: true });
});
