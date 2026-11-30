// Configures and opens the MongoDB connection from environment settings.
import mongoose from "mongoose";

export async function connectDB() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI must be set in the server environment.");
  }

  await mongoose.connect(MONGODB_URI);
  console.log("MongoDB connected.");
}
