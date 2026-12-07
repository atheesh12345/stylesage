import { Schema, Types, model } from 'mongoose';

/** Fallback image store (STORAGE = mongo). Cut-outs are small WebP files, well under Mongo's 16 MB limit. */
const imageSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

export const Image = model('Image', imageSchema);
