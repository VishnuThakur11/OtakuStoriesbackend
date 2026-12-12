import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type StorageProvider = 'cloudinary' | 'local';

export interface IMediaAsset extends Document {
  filename: string;
  originalName: string;
  url: string;
  provider: StorageProvider;
  publicId?: string;
  mimeType: string;
  sizeBytes: number;
  novelId?: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const mediaAssetSchema = new Schema<IMediaAsset>(
  {
    filename: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    provider: {
      type: String,
      enum: ['cloudinary', 'local'],
      default: 'local',
      required: true,
    },
    publicId: {
      type: String,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    novelId: {
      type: Schema.Types.ObjectId,
      ref: 'Novel',
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

export const MediaAsset = mongoose.model<IMediaAsset>('MediaAsset', mediaAssetSchema);
