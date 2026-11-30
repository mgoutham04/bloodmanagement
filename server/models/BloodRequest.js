// Stores requester submissions and the current administrative workflow status.
import mongoose from "mongoose";
import { BLOOD_GROUPS } from "./BloodInventory.js";

export const REQUEST_STATUSES = [
  "Pending",
  "Approved",
  "Partially Approved",
  "Ready for Collection",
  "Rejected",
  "Completed",
];

const bloodRequestSchema = new mongoose.Schema({
  requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true, index: true },
  patientReferenceId: { type: String, trim: true, maxlength: 60, default: "" },
  bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
  unitsRequested: { type: Number, required: true, min: 1, validate: Number.isInteger },
  unitsApproved: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  emergencyLevel: { type: String, required: true, enum: ["Normal", "Urgent", "Critical"] },
  requiredDateTime: { type: Date, required: true },
  status: { type: String, required: true, enum: REQUEST_STATUSES, default: "Pending" },
  notes: { type: String, trim: true, maxlength: 1000, default: "" },
}, { timestamps: true, versionKey: false });

bloodRequestSchema.index({ bloodBankId: 1, createdAt: -1 });
bloodRequestSchema.index({ requesterUserId: 1, createdAt: -1 });

export default mongoose.model("BloodRequest", bloodRequestSchema);
