// Tracks a blood bank's receipt and response to a hospital request.
import mongoose from "mongoose";
import { UNIT_OF_MEASURES } from "./BloodInventory.js";
import { normalizeCity } from "../utils/city.js";

export const RECIPIENT_STATUSES = [
  "New",
  "Viewed",
  "Available",
  "Partially Available",
  "Not Available",
  "Offer Selected",
  "Closed",
  "Cancelled",
];

const requestRecipientSchema = new mongoose.Schema({
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodRequest", required: true },
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true },
  city: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 100,
    set: normalizeCity,
  },
  recipientStatus: { type: String, required: true, enum: RECIPIENT_STATUSES, default: "New" },
  offeredQuantity: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger },
  unitOfMeasure: { type: String, required: true, enum: UNIT_OF_MEASURES },
  adminRemarks: { type: String, trim: true, maxlength: 1000, default: "" },
  expectedCollectionTime: { type: Date },
  respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  respondedAt: { type: Date },
  offerSelectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  offerSelectedAt: { type: Date },
  closedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  closedAt: { type: Date },
}, { timestamps: true, versionKey: false });

requestRecipientSchema.index({ requestId: 1, bloodBankId: 1 }, { unique: true });
requestRecipientSchema.index({ bloodBankId: 1, recipientStatus: 1, createdAt: -1 });
requestRecipientSchema.index({ city: 1, createdAt: -1 });

export default mongoose.model("RequestRecipient", requestRecipientSchema);
