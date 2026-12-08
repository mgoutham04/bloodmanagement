// Serves and acknowledges notifications for the authenticated blood-bank admin.
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { asyncHandler, HttpError } from "../utils/http.js";

export const getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ userId: req.user._id })
    .select("_id requestId type title message readAt createdAt")
    .sort({ createdAt: -1 })
    .limit(20);
  res.json({ notifications });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Notification ID is invalid.");
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { readAt: new Date() } },
    { new: true },
  ).select("_id requestId type title message readAt createdAt");
  if (!notification) throw new HttpError(404, "Notification not found.");
  res.json({ notification });
});
