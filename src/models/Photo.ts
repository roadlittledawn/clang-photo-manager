import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IPhotoTag {
  name: string
  slug: string
  source: 'manual' | 'ai'
  confidence?: number
}

export interface IThumbnailKeys {
  sm?: string
  md?: string
  lg?: string
}

export interface IPhoto extends Document {
  s3Key: string
  thumbnailKeys: IThumbnailKeys
  filename: string
  mimeType: string
  sha256: string
  sizeBytes: number
  width?: number
  height?: number
  takenAt?: Date
  uploadedAt: Date
  exif?: Record<string, unknown>
  gpsLat?: number
  gpsLng?: number
  aiTagsGeneratedAt?: Date
  rotation?: number
  tags: IPhotoTag[]
}

const PhotoTagSchema = new Schema<IPhotoTag>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true },
    source: { type: String, enum: ['manual', 'ai'], required: true },
    confidence: { type: Number, min: 0, max: 1 },
  },
  { _id: false }
)

const PhotoSchema = new Schema<IPhoto>(
  {
    s3Key: { type: String, required: true, unique: true },
    thumbnailKeys: {
      sm: String,
      md: String,
      lg: String,
    },
    filename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sha256: { type: String, required: true, unique: true },
    sizeBytes: { type: Number, required: true },
    width: Number,
    height: Number,
    takenAt: Date,
    uploadedAt: { type: Date, default: Date.now },
    exif: { type: Schema.Types.Mixed },
    gpsLat: Number,
    gpsLng: Number,
    aiTagsGeneratedAt: Date,
    rotation: { type: Number, enum: [0, 90, 180, 270], default: 0 },
    tags: { type: [PhotoTagSchema], default: [] },
  },
  { timestamps: false }
)

PhotoSchema.index({ takenAt: -1, _id: -1 })
PhotoSchema.index({ 'tags.slug': 1 })
PhotoSchema.index({ gpsLat: 1, gpsLng: 1 })

export const Photo: Model<IPhoto> =
  mongoose.models.Photo ?? mongoose.model<IPhoto>('Photo', PhotoSchema)
