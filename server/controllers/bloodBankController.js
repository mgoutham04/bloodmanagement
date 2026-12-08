import BloodBank from "../models/BloodBank.js";
import BloodRequest from "../models/BloodRequest.js";
import RequestRecipient from "../models/RequestRecipient.js";
import { syncCityRequestsForBloodBank } from "../services/requestRecipientService.js";
import { normalizeCity } from "../utils/city.js";
import { asyncHandler, HttpError, requireText } from "../utils/http.js";

const phonePattern = /^\+?[0-9\s().-]{7,30}$/;

function isProfileComplete(bloodBank) {
  return [bloodBank.name, bloodBank.city, bloodBank.state, bloodBank.pincode, bloodBank.address, bloodBank.phone]
    .every((value) => typeof value === "string" && value.trim());
}

async function getOrCreateBloodBank(user) {
  let bloodBank = await BloodBank.findOne({ adminUserId: user._id });
  if (!bloodBank) {
    bloodBank = await BloodBank.create({
      name: user.organizationName || user.name,
      city: normalizeCity(user.city),
      phone: user.phone,
      adminUserId: user._id,
      isActive: false,
      isVerified: false,
    });
  }
  return bloodBank;
}

async function getPendingAssignedRequestCount(bloodBankId) {
  const requestIds = await RequestRecipient.distinct("requestId", { bloodBankId });
  return BloodRequest.countDocuments({ _id: { $in: requestIds }, status: "Pending" });
}

export const getMyBloodBankProfile = asyncHandler(async (req, res) => {
  const bloodBank = await getOrCreateBloodBank(req.user);
  const assignedRequestCount = await RequestRecipient.countDocuments({ bloodBankId: bloodBank._id });
  const pendingRequestCount = await getPendingAssignedRequestCount(bloodBank._id);
  res.json({
    profile: bloodBank,
    assignedRequestCount,
    pendingRequestCount,
    isProfileComplete: isProfileComplete(bloodBank),
  });
});

export const updateMyBloodBankProfile = asyncHandler(async (req, res) => {
  const bloodBank = await getOrCreateBloodBank(req.user);
  const name = requireText(req.body.name, "Blood bank name", 160);
  const city = normalizeCity(requireText(req.body.city, "City", 100));
  const state = requireText(req.body.state, "State", 100);
  const pincode = requireText(req.body.pincode, "Pincode", 20);
  const address = requireText(req.body.address, "Address", 300);
  const phone = requireText(req.body.phone, "Phone number", 30);
  if (!phonePattern.test(phone)) throw new HttpError(400, "Enter a valid phone number.");

  bloodBank.name = name;
  bloodBank.city = city;
  bloodBank.state = state;
  bloodBank.pincode = pincode;
  bloodBank.address = address;
  bloodBank.phone = phone;
  bloodBank.isActive = true;
  bloodBank.isVerified = process.env.NODE_ENV !== "production";
  await bloodBank.save();

  const syncResult = await syncCityRequestsForBloodBank(bloodBank._id);
  res.json({
    profile: bloodBank,
    assignedRequestCount: syncResult.totalAssignedRequests,
    pendingRequestCount: syncResult.diagnostics.matchingPendingRequestCount,
    isProfileComplete: true,
    message: syncResult.newlyAssignedRequests > 0
      ? "Request assigned successfully."
      : bloodBank.isVerified && syncResult.diagnostics.matchingPendingRequestCount === 0
        ? "No pending requests exist in your city."
        : bloodBank.isVerified
          ? "Blood bank profile saved."
          : "Blood bank profile saved. Demo verification is only available in development.",
    ...(process.env.NODE_ENV !== "production" ? { diagnostics: syncResult.diagnostics } : {}),
  });
});

export const verifyMyBloodBankForDemo = asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    throw new HttpError(403, "Demo verification is only available outside production.");
  }
  const bloodBank = await getOrCreateBloodBank(req.user);
  if (!isProfileComplete(bloodBank)) {
    throw new HttpError(409, "Complete your blood bank profile before receiving city requests.");
  }

  bloodBank.isActive = true;
  bloodBank.isVerified = true;
  await bloodBank.save();
  const syncResult = await syncCityRequestsForBloodBank(bloodBank._id);
  res.json({
    profile: bloodBank,
    assignedRequestCount: syncResult.totalAssignedRequests,
    pendingRequestCount: syncResult.diagnostics.matchingPendingRequestCount,
    isProfileComplete: true,
    message: syncResult.newlyAssignedRequests > 0
      ? "Request assigned successfully."
      : syncResult.diagnostics.matchingPendingRequestCount === 0
        ? "No pending requests exist in your city."
        : "Your blood bank is verified; matching pending requests are already assigned.",
    ...(process.env.NODE_ENV !== "production" ? { diagnostics: syncResult.diagnostics } : {}),
  });
});

export const syncMyCityRequests = asyncHandler(async (req, res) => {
  const bloodBank = await BloodBank.findOne({ adminUserId: req.user._id });
  if (!bloodBank) throw new HttpError(404, "Complete your blood bank profile before receiving city requests.");

  const syncResult = await syncCityRequestsForBloodBank(bloodBank._id);
  const { diagnostics, ...result } = syncResult;
  res.json({
    ...result,
    ...(process.env.NODE_ENV !== "production" ? { diagnostics } : {}),
  });
});
