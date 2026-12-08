// Records an auditable event for each blood-request status change.
import mongoose from "mongoose";
import { REQUEST_STATUSES } from "./BloodRequest.js";

const requestStatusHistorySchema = new mongoose.Schema({
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodRequest", required: true, index: true },
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", index: true },
  status: { type: String, required: true, enum: REQUEST_STATUSES },
  updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  remarks: { type: String, trim: true, maxlength: 1000, default: "" },
}, { timestamps: { createdAt: "updatedAt", updatedAt: false }, versionKey: false });

requestStatusHistorySchema.index({ requestId: 1, updatedAt: -1 });

export default mongoose.model("RequestStatusHistory", requestStatusHistorySchema);
