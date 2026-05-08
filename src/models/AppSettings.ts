import mongoose, { Schema, Document, Model } from 'mongoose'

export interface IAppSettings extends Document {
  passwordHash: string | null
  updatedAt: Date
}

const AppSettingsSchema = new Schema<IAppSettings>({
  passwordHash: { type: String, default: null },
  updatedAt:    { type: Date, default: Date.now },
})

export const AppSettings: Model<IAppSettings> =
  mongoose.models.AppSettings ?? mongoose.model<IAppSettings>('AppSettings', AppSettingsSchema)
