// Stores blood-bank contact details and ownership for admin authorization.
import mongoose from "mongoose";
import { BLOOD_GROUPS } from "./BloodInventory.js";

const defaultMinimumStock = { "O+": 10, "O-": 5, "A+": 8, "A-": 4, "B+": 7, "B-": 4, "AB+": 4, "AB-": 3 };

const bloodBankSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  address: { type: String, required: true, trim: true, maxlength: 300 },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  adminUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  minimumStockByGroup: {
    type: Map,
    of: { type: Number, min: 0, validate: Number.isInteger },
    default: () => defaultMinimumStock,
    validate: {
      validator(value) { return [...value.keys()].every((group) => BLOOD_GROUPS.includes(group)); },
      message: "Minimum stock rules contain an unsupported blood group.",
    },
  },
}, { timestamps: true, versionKey: false });

export default mongoose.model("BloodBank", bloodBankSchema);
