// Backfills product-aware request fields without deleting legacy request data.
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { REQUEST_PRIORITIES } from "../models/BloodRequest.js";

dotenv.config();

function isMissing(value) {
  return value === undefined || value === null;
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

async function migrate() {
  await connectDB();
  const requests = mongoose.connection.collection("bloodrequests");
  const users = mongoose.connection.collection("users");
  let migrated = 0;
  let needsReview = 0;

  for await (const request of requests.find({})) {
    const updates = {};
    let requester;
    if (isMissing(request.hospitalName) || isMissing(request.contactPhone)) {
      requester = request.requesterUserId
        ? await users.findOne({ _id: request.requesterUserId }, { projection: { organizationName: 1, phone: 1 } })
        : null;
    }

    if (isMissing(request.requestId)) {
      updates.requestId = `REQ-${request._id.toString().toUpperCase()}`;
    }
    if (isMissing(request.productType)) {
      updates.productType = "Whole Blood";
    }
    if (isMissing(request.hospitalName) && requester?.organizationName) {
      updates.hospitalName = requester.organizationName;
    }
    if (isMissing(request.contactPhone) && requester?.phone) {
      updates.contactPhone = requester.phone;
    }
    if (isMissing(request.quantityRequested) && isNonNegativeInteger(request.unitsRequested) && request.unitsRequested > 0) {
      updates.quantityRequested = request.unitsRequested;
    }
    if (isMissing(request.quantityApproved)) {
      updates.quantityApproved = isNonNegativeInteger(request.unitsApproved) ? request.unitsApproved : 0;
    }
    if (isMissing(request.unitOfMeasure)) {
      updates.unitOfMeasure = "Unit";
    }
    if (isMissing(request.priorityLevel)) {
      updates.priorityLevel = REQUEST_PRIORITIES.includes(request.emergencyLevel)
        ? request.emergencyLevel
        : "Normal";
    }
    if (isMissing(request.adminRemarks)) {
      updates.adminRemarks = "";
    }

    if (Object.keys(updates).length === 0) continue;

    const hasRequiredContact = !isMissing(request.hospitalName) || Boolean(updates.hospitalName);
    const hasRequiredPhone = !isMissing(request.contactPhone) || Boolean(updates.contactPhone);
    if (!hasRequiredContact || !hasRequiredPhone) {
      needsReview += 1;
      console.warn(`Request ${request._id} has no saved requester contact details; review it manually.`);
    }

    updates.updatedAt = new Date();
    await requests.updateOne({ _id: request._id }, { $set: updates });
    migrated += 1;
  }

  console.log(`Blood requests updated in place: ${migrated}.`);
  console.log(`Requests needing manual contact review: ${needsReview}.`);
  console.log("Legacy request documents and fields were retained.");
}

try {
  await migrate();
} catch (error) {
  console.error("Blood request migration failed.", error);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
