// Stores blood product inventory by blood-bank product-unit code.
import mongoose from "mongoose";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
export const BLOOD_PRODUCT_TYPES = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"];
export const UNIT_OF_MEASURES = ["Unit", "Bag", "Pack"];
export const STORAGE_STATUSES = ["Available", "Reserved", "Issued", "Expired", "Discarded"];
export const TEST_STATUSES = ["Pending Verification", "Verified", "Hold"];

const bloodInventorySchema = new mongoose.Schema({
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true, index: true },
  unitCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  productType: { type: String, required: true, enum: BLOOD_PRODUCT_TYPES },
  bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
  quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
  reservedQuantity: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger },
  unitOfMeasure: { type: String, required: true, enum: UNIT_OF_MEASURES, default: "Unit" },
  collectionDate: { type: Date, required: true },
  processingDate: { type: Date },
  expiryDate: { type: Date, required: true },
  expiryVerified: { type: Boolean, default: false, required: true },
  storageLocation: { type: String, required: true, trim: true, maxlength: 160 },
  storageStatus: { type: String, enum: STORAGE_STATUSES, default: "Available", required: true },
  testStatus: { type: String, enum: TEST_STATUSES, default: "Pending Verification", required: true },
  notes: { type: String, trim: true, default: "" },
}, { timestamps: true, versionKey: false });

bloodInventorySchema.index({ bloodBankId: 1, unitCode: 1 }, { unique: true });
bloodInventorySchema.index({ bloodBankId: 1, productType: 1, bloodGroup: 1, expiryDate: 1 });
bloodInventorySchema.index({ productType: 1 });
bloodInventorySchema.index({ bloodGroup: 1 });
bloodInventorySchema.index({ expiryDate: 1 });
bloodInventorySchema.index({ storageStatus: 1 });

export default mongoose.model("BloodInventory", bloodInventorySchema);
