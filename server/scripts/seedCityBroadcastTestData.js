import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import BloodBank from "../models/BloodBank.js";
import BloodRequest from "../models/BloodRequest.js";
import User from "../models/User.js";
import { backfillPendingRequestsForBloodBank } from "../services/requestRecipientService.js";
import { hashPassword } from "../utils/password.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env") });

const adminEmail = "city-broadcast-admin@example.test";
const requesterEmail = "city-broadcast-requester@example.test";
const requestId = "REQ-CITY-BROADCAST-DEMO";

function getTestDatabaseUri() {
  const uri = process.env.MONGODB_TEST_URI;
  if (!uri) throw new Error("Set MONGODB_TEST_URI to an isolated test database ending in _test.");
  if (process.env.NODE_ENV === "production") throw new Error("The city-broadcast fixture cannot run in production.");

  const databaseName = decodeURIComponent(new URL(uri).pathname.replace(/^\/+/, ""));
  if (!databaseName.toLowerCase().endsWith("_test")) {
    throw new Error("MONGODB_TEST_URI must target a database whose name ends in _test.");
  }

  const password = process.env.CITY_BROADCAST_TEST_PASSWORD;
  if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Set CITY_BROADCAST_TEST_PASSWORD to an 8-72 byte password for the demo accounts.");
  }
  return { uri, password };
}

async function seedUser({ email, name, role, organizationName, passwordHash }) {
  return User.findOneAndUpdate(
    { email },
    {
      $set: { name, role, organizationName, city: "bellary", phone: "+91 80000 00000", passwordHash },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
}

async function seedCityBroadcastTestData() {
  const { uri, password } = getTestDatabaseUri();
  await mongoose.connect(uri);

  const passwordHash = await hashPassword(password);
  const admin = await seedUser({
    email: adminEmail,
    name: "City Broadcast Demo Admin",
    role: "Admin",
    organizationName: "City Broadcast Demo Blood Bank",
    passwordHash,
  });
  const requester = await seedUser({
    email: requesterEmail,
    name: "City Broadcast Demo Requester",
    role: "HospitalRequester",
    organizationName: "City Broadcast Demo Hospital",
    passwordHash,
  });

  const bloodBank = await BloodBank.findOneAndUpdate(
    { adminUserId: admin._id },
    {
      $set: {
        name: "City Broadcast Demo Blood Bank",
        address: "100 Demo Road",
        city: "Bellary",
        state: "Karnataka",
        pincode: "580001",
        phone: "+91 80000 00000",
        isActive: true,
        isVerified: true,
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  const bloodRequest = await BloodRequest.findOneAndUpdate(
    { requestId },
    {
      $set: {
        requesterUserId: requester._id,
        city: " BELLARY ",
        hospitalName: "City Broadcast Demo Hospital",
        hospitalAddress: "200 Demo Avenue",
        contactPhone: "+91 80000 00001",
        patientReferenceId: "DEMO-REFERENCE-001",
        productType: "Red Blood Cells",
        bloodGroup: "O+",
        quantityRequested: 1,
        quantityApproved: 0,
        unitOfMeasure: "Unit",
        priorityLevel: "Normal",
        requiredDateTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "Pending",
        broadcastStatus: "Not Broadcast",
        adminRemarks: "",
        recipients: [],
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  const assignedCount = await backfillPendingRequestsForBloodBank(bloodBank);
  await BloodRequest.updateOne(
    { _id: bloodRequest._id },
    { $set: { broadcastStatus: "Broadcasted", broadcastedAt: new Date() } },
  );

  console.log(`Seeded Admin: ${adminEmail} (${admin._id})`);
  console.log(`Seeded HospitalRequester: ${requesterEmail} (${requester._id})`);
  console.log(`Seeded BloodBank: ${bloodBank._id} (city=${bloodBank.city}, active=${bloodBank.isActive}, verified=${bloodBank.isVerified})`);
  console.log(`Seeded request: ${requestId} (${bloodRequest._id}); new assignments: ${assignedCount}`);
  console.log("Use CITY_BROADCAST_TEST_PASSWORD to log in. Refresh the Admin Blood Requests page to verify assignment.");
}

seedCityBroadcastTestData()
  .catch((error) => {
    console.error("Could not seed city-broadcast test data:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
