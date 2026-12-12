import mongoose, { type Document, Schema, type Types } from 'mongoose';
import type { PublishStatus } from './Novel.js';

export type IllustrationPlacement = 'chapter-start' | 'chapter-end';

export interface IChapterIllustration {
  imageUrl: string;
  caption?: string;
  placement: IllustrationPlacement;
}

export interface IChapter extends Document {
  novelId: Types.ObjectId;
  chapterNumber: number;
  title: string;
  content: string;
  comicPages: string[];
  illustrations: IChapterIllustration[];
  status: PublishStatus;
  wordCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const illustrationSchema = new Schema<IChapterIllustration>(
  {
    imageUrl: { type: String, required: true, trim: true },
    caption: { type: String, trim: true, maxlength: 240 },
    placement: {
      type: String,
      enum: ['chapter-start', 'chapter-end'],
      default: 'chapter-start',
    },
  },
  { _id: false }
);

const chapterSchema = new Schema<IChapter>(
  {
    novelId: {
      type: Schema.Types.ObjectId,
      ref: 'Novel',
      required: true,
      index: true,
    },
    chapterNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    content: {
      type: String,
      required: true,
      default: '',
    },
    comicPages: {
      type: [String],
      default: [],
    },
    illustrations: {
      type: [illustrationSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      index: true,
    },
    wordCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

chapterSchema.index({ novelId: 1, chapterNumber: 1 }, { unique: true });

export const Chapter = mongoose.model<IChapter>('Chapter', chapterSchema);
