import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IBookmark {
  chapterNumber: number;
  pageNumber: number;
  label: string;
  createdAt: Date;
}

export interface IReadingProgress extends Document {
  userId: Types.ObjectId;
  novelId: Types.ObjectId;
  currentChapterNumber: number;
  currentPage: number;
  scrollPercent: number;
  bookmarks: IBookmark[];
  updatedAt: Date;
  createdAt: Date;
}

const bookmarkSchema = new Schema<IBookmark>(
  {
    chapterNumber: { type: Number, required: true, min: 1 },
    pageNumber: { type: Number, required: true, min: 1 },
    label: { type: String, trim: true, maxlength: 120, default: 'Bookmark' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const readingProgressSchema = new Schema<IReadingProgress>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    novelId: {
      type: Schema.Types.ObjectId,
      ref: 'Novel',
      required: true,
      index: true,
    },
    currentChapterNumber: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    currentPage: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    scrollPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    bookmarks: {
      type: [bookmarkSchema],
      default: [],
    },
  },
  { timestamps: true }
);

readingProgressSchema.index({ userId: 1, novelId: 1 }, { unique: true });

export const ReadingProgress = mongoose.model<IReadingProgress>(
  'ReadingProgress',
  readingProgressSchema
);
