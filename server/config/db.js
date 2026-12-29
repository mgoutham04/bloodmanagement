// Configures and opens the MongoDB connection from environment settings.
import mongoose from "mongoose";

export function logMongoConnectionDiagnostics() {
  const uri = process.env.MONGODB_URI ?? "";
  const match = /^(mongodb(?:\+srv)?):\/\/([^/?#]*)/i.exec(uri);
  const authority = match?.[2] ?? "";
  const hosts = authority.slice(authority.lastIndexOf("@") + 1).split(",").filter(Boolean);

  console.info({
    nodeVersion: process.version,
    mongooseVersion: mongoose.version,
    uriProtocol: match?.[1]?.toLowerCase() ?? "unknown",
    uriHostCount: hosts.length,
  });
}

export async function connectDB() {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000
  });
  console.log("MongoDB connected.");
}
