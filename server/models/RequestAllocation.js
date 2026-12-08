// Links a request to product inventory explicitly allocated by an admin.
import mongoose from "mongoose";

export const ALLOCATION_STATUSES = ["Reserved", "Issued", "Released"];

const requestAllocationSchema = new mongoose.Schema({
  requestId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodRequest", required: true, index: true },
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true, index: true },
  inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodInventory", required: true, index: true },
  allocatedQuantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  allocatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  allocationStatus: { type: String, required: true, enum: ALLOCATION_STATUSES },
  createdAt: { type: Date, required: true, default: Date.now },
}, { versionKey: false });

requestAllocationSchema.index({ requestId: 1, allocationStatus: 1 });
requestAllocationSchema.index({ bloodBankId: 1, requestId: 1, allocationStatus: 1 });
requestAllocationSchema.index({ inventoryId: 1, allocationStatus: 1 });

export default mongoose.model("RequestAllocation", requestAllocationSchema);
