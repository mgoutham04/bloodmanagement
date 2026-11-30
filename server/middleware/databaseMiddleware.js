// Fails database-backed requests promptly when MongoDB is not connected.
import mongoose from "mongoose";
import { HttpError } from "../utils/http.js";

export function requireDatabase(_req, _res, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(new HttpError(503, "Database is not connected. Configure MONGODB_URI and retry."));
  }
  return next();
}
