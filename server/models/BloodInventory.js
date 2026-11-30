// Stores blood stock by blood-bank unit code, including quantity and expiry.
import mongoose from "mongoose";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

const bloodInventorySchema = new mongoose.Schema({
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true, index: true },
  unitCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
  quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  collectionDate: { type: Date, required: true },
  expiryDate: {
    type: Date,
    required: true,
    validate: { validator(value) { return !this.collectionDate || value > this.collectionDate; }, message: "Expiry date must be after collection date." },
  },
  storageLocation: { type: String, required: true, trim: true, maxlength: 160 },
  status: { type: String, enum: ["Available", "Reserved", "Issued", "Expired"], default: "Available", required: true },
}, { timestamps: true, versionKey: false });

bloodInventorySchema.index({ bloodBankId: 1, unitCode: 1 }, { unique: true });
bloodInventorySchema.index({ bloodBankId: 1, bloodGroup: 1, expiryDate: 1 });

export default mongoose.model("BloodInventory", bloodInventorySchema);
