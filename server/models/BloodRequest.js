// Stores requester submissions and their administrative blood-product workflow.
import mongoose from "mongoose";
import {
  BLOOD_GROUPS,
  BLOOD_PRODUCT_TYPES,
  UNIT_OF_MEASURES,
} from "./BloodInventory.js";
import { normalizeCity } from "../utils/city.js";

export const REQUEST_STATUSES = [
  "Pending",
  "Under Review",
  "Partially Approved",
  "Approved",
  "Reserved",
  "Ready for Collection",
  "Rejected",
  "Completed",
  "Cancelled",
];
export const REQUEST_PRIORITIES = ["Normal", "Urgent", "Critical"];
export const BROADCAST_STATUSES = ["Not Broadcast", "Broadcasted", "Closed"];

const requestRecipientSchema = new mongoose.Schema({
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true },
  status: { type: String, required: true, enum: REQUEST_STATUSES, default: "Pending" },
  quantityApproved: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger },
  adminRemarks: { type: String, trim: true, maxlength: 1000, default: "" },
}, { _id: false });

const bloodRequestSchema = new mongoose.Schema({
  requestId: {
    type: String,
    required: true,
    default: () => `REQ-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
  },
  requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", index: true },
  recipients: { type: [requestRecipientSchema], default: [] },
  city: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 100,
    set: normalizeCity,
  },
  state: { type: String, trim: true, maxlength: 100, default: "" },
  pincode: { type: String, trim: true, maxlength: 20, default: "" },
  hospitalName: { type: String, required: true, trim: true, maxlength: 160 },
  hospitalAddress: { type: String, trim: true, maxlength: 300, default: "" },
  doctorOrHospitalReferenceNumber: { type: String, trim: true, maxlength: 100, default: "" },
  additionalNotes: { type: String, trim: true, maxlength: 500, default: "" },
  patientReferenceId: { type: String, trim: true, maxlength: 60, default: "" },
  contactPhone: { type: String, required: true, trim: true, maxlength: 30 },
  productType: { type: String, required: true, enum: BLOOD_PRODUCT_TYPES },
  bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
  quantityRequested: { type: Number, required: true, min: 1, validate: Number.isInteger },
  quantityApproved: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger },
  unitOfMeasure: { type: String, required: true, enum: UNIT_OF_MEASURES },
  priorityLevel: { type: String, required: true, enum: REQUEST_PRIORITIES, default: "Normal" },
  requiredDateTime: { type: Date, required: true },
  broadcastStatus: { type: String, required: true, enum: BROADCAST_STATUSES, default: "Not Broadcast" },
  broadcastedAt: { type: Date },
  selectedBloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank" },
  selectedOfferId: { type: mongoose.Schema.Types.ObjectId },
  status: { type: String, required: true, enum: REQUEST_STATUSES, default: "Pending" },
  adminRemarks: { type: String, trim: true, maxlength: 1000, default: "" },
  cancelledAt: { type: Date },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  cancellationReason: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true, versionKey: false });

bloodRequestSchema.index({ bloodBankId: 1, createdAt: -1 });
bloodRequestSchema.index({ requesterUserId: 1, createdAt: -1 });
bloodRequestSchema.index({ bloodBankId: 1, productType: 1, bloodGroup: 1, status: 1 });
bloodRequestSchema.index({ "recipients.bloodBankId": 1, createdAt: -1 });
bloodRequestSchema.index({ city: 1, createdAt: -1 });
bloodRequestSchema.index(
  { requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: "string" } } },
);

export default mongoose.model("BloodRequest", bloodRequestSchema);
