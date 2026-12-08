// Fails database-backed requests promptly when MongoDB is not connected.
import mongoose from "mongoose";

export const requireDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: "Database temporarily unavailable. Please retry.",
    });
  }
  next();
};
