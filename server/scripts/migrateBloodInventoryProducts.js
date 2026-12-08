// Backfills product fields in place without removing existing inventory documents.
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";

dotenv.config();

function missingOrNull(field) {
  return { $or: [{ [field]: { $exists: false } }, { [field]: null }] };
}

async function backfill(collection, field, value) {
  const result = await collection.updateMany(missingOrNull(field), {
    $set: { [field]: value, updatedAt: new Date() },
  });
  console.log(`${field}: ${result.modifiedCount} existing records updated.`);
}

async function migrate() {
  await connectDB();
  const inventory = mongoose.connection.collection("bloodinventories");

  await backfill(inventory, "productType", "Whole Blood");
  await backfill(inventory, "unitOfMeasure", "Unit");
  await backfill(inventory, "testStatus", "Pending Verification");
  await backfill(inventory, "notes", "");
  await backfill(inventory, "expiryVerified", false);

  const legacyStorageStatuses = ["Available", "Reserved", "Issued", "Expired"];
  for (const storageStatus of legacyStorageStatuses) {
    const result = await inventory.updateMany({
      $and: [missingOrNull("storageStatus"), { status: storageStatus }],
    }, {
      $set: { storageStatus, updatedAt: new Date() },
    });
    console.log(`storageStatus ${storageStatus}: ${result.modifiedCount} existing records updated.`);
  }
  await backfill(inventory, "storageStatus", "Available");
  console.log("Blood product inventory migration finished; no inventory documents were deleted.");
}

try {
  await migrate();
} catch (error) {
  console.error("Blood product inventory migration failed.", error);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
