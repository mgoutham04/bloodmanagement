// Stores editable minimum and warning quantities for one bank/product/group.
import mongoose from "mongoose";
import { BLOOD_GROUPS, BLOOD_PRODUCT_TYPES, UNIT_OF_MEASURES } from "./BloodInventory.js";

const productStockSettingsSchema = new mongoose.Schema({
  bloodBankId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodBank", required: true },
  productType: { type: String, required: true, enum: BLOOD_PRODUCT_TYPES },
  bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
  minimumQuantity: { type: Number, required: true, min: 0 },
  warningQuantity: { type: Number, required: true, min: 0 },
  unitOfMeasure: { type: String, required: true, enum: UNIT_OF_MEASURES },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  updatedAt: { type: Date, required: true, default: Date.now },
}, { versionKey: false });

productStockSettingsSchema.index(
  { bloodBankId: 1, productType: 1, bloodGroup: 1 },
  { unique: true },
);

export default mongoose.model("ProductStockSettings", productStockSettingsSchema);
