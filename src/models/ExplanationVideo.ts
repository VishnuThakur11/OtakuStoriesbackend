import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type VideoCategory =
  | 'Story Recap'
  | 'Character Lore'
  | 'Worldbuilding'
  | 'Series Guide';

export type VideoPublishStatus = 'draft' | 'published';

export interface IExplanationVideo extends Document {
  title: string;
  slug: string;
  category: VideoCategory;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationLabel: string;
  novelId?: Types.ObjectId;
  seriesTitle: string;
  playlistName: string;
  playlistSlug: string;
  episodeOrder: number;
  viewsCount: number;
  likedBy: Types.ObjectId[];
  status: VideoPublishStatus;
  authorId: Types.ObjectId;
  authorName: string;
  createdAt: Date;
  updatedAt: Date;
}

const explanationVideoSchema = new Schema<IExplanationVideo>(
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
    category: {
      type: String,
      enum: ['Story Recap', 'Character Lore', 'Worldbuilding', 'Series Guide'],
      default: 'Story Recap',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    videoUrl: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      default: '',
      trim: true,
    },
    durationLabel: {
      type: String,
      default: '05:00',
      trim: true,
      maxlength: 24,
    },
    novelId: {
      type: Schema.Types.ObjectId,
      ref: 'Novel',
    },
    seriesTitle: {
      type: String,
      default: 'Otaku Story Original',
      trim: true,
      maxlength: 140,
    },
    playlistName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    playlistSlug: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
      index: true,
    },
    episodeOrder: {
      type: Number,
      default: 1,
      min: 1,
    },
    viewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    likedBy: {
      type: [Schema.Types.ObjectId],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'published',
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
  },
  { timestamps: true }
);

explanationVideoSchema.index({ status: 1, createdAt: -1 });
explanationVideoSchema.index({ status: 1, category: 1, createdAt: -1 });
explanationVideoSchema.index({ status: 1, novelId: 1, createdAt: -1 });
explanationVideoSchema.index({ status: 1, playlistSlug: 1, episodeOrder: 1, createdAt: 1 });

export const ExplanationVideo = mongoose.model<IExplanationVideo>(
  'ExplanationVideo',
  explanationVideoSchema
);
