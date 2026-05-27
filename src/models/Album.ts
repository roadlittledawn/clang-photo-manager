import mongoose, { Schema, Document, Model, Types } from 'mongoose'

export interface IAlbumShare {
  _id: Types.ObjectId
  token: string
  expiresAt: Date
  createdAt: Date
}

export interface IAlbum extends Document {
  name: string
  slug: string
  coverPhotoId?: Types.ObjectId
  photoIds: Types.ObjectId[]
  shares: IAlbumShare[]
  shareMetadata: boolean
  createdAt: Date
}

const AlbumShareSchema = new Schema<IAlbumShare>(
  {
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
)

const AlbumSchema = new Schema<IAlbum>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    coverPhotoId: { type: Schema.Types.ObjectId, ref: 'Photo' },
    photoIds: { type: [Schema.Types.ObjectId], ref: 'Photo', default: [] },
    shares: { type: [AlbumShareSchema], default: [] },
    shareMetadata: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

// sparse: true excludes albums with no shares (empty array → no token to index),
// so multiple shareless albums don't collide on null.
AlbumSchema.index({ 'shares.token': 1 }, { unique: true, sparse: true })

export const Album: Model<IAlbum> =
  mongoose.models.Album ?? mongoose.model<IAlbum>('Album', AlbumSchema)
