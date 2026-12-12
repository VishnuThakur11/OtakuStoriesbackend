import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type PublishStatus = 'draft' | 'published';
export type SeriesFormat = 'light-novel' | 'comic';

export interface INovelCharacter {
  name: string;
  role: string;
  avatarUrl?: string;
}

export interface INovel extends Document {
  title: string;
  slug: string;
  subtitle?: string;
  synopsis: string;
  coverImageUrl: string;
  format: SeriesFormat;
  genres: string[];
  characters: INovelCharacter[];
  status: PublishStatus;
  authorId: Types.ObjectId;
  authorName: string;
  chapterCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const characterSchema = new Schema<INovelCharacter>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, required: true, trim: true, maxlength: 80 },
    avatarUrl: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const novelSchema = new Schema<INovel>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    subtitle: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    synopsis: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    coverImageUrl: {
      type: String,
      default: '',
      trim: true,
    },
    format: {
      type: String,
      enum: ['light-novel', 'comic'],
      default: 'light-novel',
      index: true,
    },
    genres: {
      type: [String],
      default: [],
    },
    characters: {
      type: [characterSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      index: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
    },
    chapterCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

novelSchema.index({ status: 1, updatedAt: -1 });
novelSchema.index({ status: 1, format: 1, updatedAt: -1 });
novelSchema.index({ status: 1, genres: 1, updatedAt: -1 });

export const Novel = mongoose.model<INovel>('Novel', novelSchema);
