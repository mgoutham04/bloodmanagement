// Stores requester and blood-bank administrator accounts.
import mongoose from "mongoose";
import { normalizeCity } from "../utils/city.js";

export const USER_ROLES = ["Admin", "HospitalRequester"];

export function normalizeUserRole(role) {
  if (role === "Admin" || role === "admin") return "admin";
  if (role === "HospitalRequester" || role === "requester") return "requester";
  return null;
}

export function canonicalUserRole(role) {
  const normalizedRole = normalizeUserRole(role);
  if (normalizedRole === "admin") return "Admin";
  if (normalizedRole === "requester") return "HospitalRequester";
  return null;
}

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: USER_ROLES },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  organizationName: { type: String, required: true, trim: true, maxlength: 160 },
  city: { type: String, required: true, trim: true, lowercase: true, maxlength: 100, set: normalizeCity },
}, { timestamps: true, versionKey: false });

export default mongoose.model("User", userSchema);
