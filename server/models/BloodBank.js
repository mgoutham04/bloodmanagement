// Stores blood-bank contact details and ownership for admin authorization.
import mongoose from "mongoose";
import { BLOOD_PRODUCT_TYPES } from "./BloodInventory.js";
import { normalizeCity } from "../utils/city.js";

const bloodBankSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  address: { type: String, trim: true, maxlength: 300, default: "" },
  city: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 100,
    default: "",
    set: normalizeCity,
  },
  state: { type: String, trim: true, maxlength: 100, default: "" },
  pincode: { type: String, trim: true, maxlength: 20, default: "" },
  isActive: { type: Boolean, required: true, default: false },
  isVerified: { type: Boolean, required: true, default: false },
  supportedProductTypes: {
    type: [{ type: String, enum: BLOOD_PRODUCT_TYPES }],
    default: [],
  },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  adminUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
}, { timestamps: true, versionKey: false });

bloodBankSchema.index({ city: 1, isActive: 1, isVerified: 1, supportedProductTypes: 1 });

export default mongoose.model("BloodBank", bloodBankSchema);
