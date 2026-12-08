// Stores persistent, user-scoped in-app notifications.
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodRequest", required: true },
  type: { type: String, required: true, enum: ["request-broadcast", "request-response", "offer-selected"] },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  readAt: { type: Date },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
