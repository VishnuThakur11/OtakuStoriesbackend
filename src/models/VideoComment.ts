import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IVideoComment extends Document {
  videoId: Types.ObjectId;
  userId: Types.ObjectId;
  authorName: string;
  authorRole: 'admin' | 'watcher';
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

const videoCommentSchema = new Schema<IVideoComment>(
  {
    videoId: {
      type: Schema.Types.ObjectId,
      ref: 'ExplanationVideo',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    authorRole: {
      type: String,
      enum: ['admin', 'watcher'],
      default: 'watcher',
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1500,
    },
  },
  { timestamps: true }
);

videoCommentSchema.index({ videoId: 1, createdAt: -1 });

export const VideoComment = mongoose.model<IVideoComment>('VideoComment', videoCommentSchema);
