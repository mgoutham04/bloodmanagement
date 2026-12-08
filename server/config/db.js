// Configures and opens the MongoDB connection from environment settings.
import mongoose from "mongoose";

export const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB connected.");
};
