// Stores requester and blood-bank administrator accounts.
import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: ["admin", "requester"] },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  organizationName: { type: String, required: true, trim: true, maxlength: 160 },
}, { timestamps: true, versionKey: false });

export default mongoose.model("User", userSchema);
