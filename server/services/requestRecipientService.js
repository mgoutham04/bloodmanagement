import BloodBank from "../models/BloodBank.js";
import BloodRequest from "../models/BloodRequest.js";
import RequestRecipient from "../models/RequestRecipient.js";
import { normalizeCity, normalizedCityExpression } from "../utils/city.js";
import { HttpError } from "../utils/http.js";

async function ensureRecipientAssignment({ bloodBank, request }) {
  const filter = { requestId: request._id, bloodBankId: bloodBank._id };
  try {
    const result = await RequestRecipient.updateOne(
      filter,
      {
        $setOnInsert: {
          requestId: request._id,
          bloodBankId: bloodBank._id,
          city: normalizeCity(request.city),
          recipientStatus: "New",
          offeredQuantity: 0,
          unitOfMeasure: request.unitOfMeasure,
        },
      },
      { upsert: true },
    );
    return result.upsertedCount ?? 0;
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (await RequestRecipient.exists(filter)) return 0;
    throw error;
  }
}

export async function ensureRequestRecipientAssignments(bloodBanks, requests) {
  const assignments = [];
  for (const bloodBank of bloodBanks) {
    const bankCity = normalizeCity(bloodBank.city);
    for (const request of requests) {
      if (bankCity && bankCity === normalizeCity(request.city)) {
        assignments.push({ bloodBank, request });
      }
    }
  }
  if (assignments.length === 0) return 0;

  const assignedCounts = await Promise.all(assignments.map(ensureRecipientAssignment));
  const assignedCount = assignedCounts.reduce((total, count) => total + count, 0);

  await Promise.all(assignments.map(({ bloodBank, request }) => BloodRequest.updateOne(
    {
      _id: request._id,
      recipients: { $not: { $elemMatch: { bloodBankId: bloodBank._id } } },
    },
    {
      $push: {
        recipients: {
          bloodBankId: bloodBank._id,
          status: request.status === "Under Review" ? "Under Review" : "Pending",
          quantityApproved: 0,
          adminRemarks: "",
        },
      },
    },
    { runValidators: true },
  )));

  return assignedCount;
}

export async function syncCityRequestsForBloodBank(bloodBankId) {
  const bloodBank = await BloodBank.findById(bloodBankId);
  if (!bloodBank) throw new HttpError(404, "Blood bank profile was not found.");
  const city = normalizeCity(bloodBank.city);
  const cityFilter = city ? { $expr: { $eq: [normalizedCityExpression("$city"), city] } } : null;

  const matchingPendingRequestCount = cityFilter
    ? await BloodRequest.countDocuments({ status: "Pending", ...cityFilter })
    : 0;
  const eligible = Boolean(city && bloodBank.isActive && bloodBank.isVerified);
  const requests = eligible
    ? await BloodRequest.find({
      status: { $in: ["Pending", "Under Review"] },
      ...cityFilter,
    }).select("_id city unitOfMeasure").lean()
    : [];
  const newlyAssignedRequests = eligible
    ? await ensureRequestRecipientAssignments([bloodBank], requests)
    : 0;
  const totalAssignedRequests = await RequestRecipient.countDocuments({ bloodBankId: bloodBank._id });

  return {
    matchedRequests: requests.length,
    newlyAssignedRequests,
    totalAssignedRequests,
    diagnostics: {
      bloodBankId: bloodBank._id.toString(),
      normalizedCity: city,
      isActive: bloodBank.isActive,
      isVerified: bloodBank.isVerified,
      matchingPendingRequestCount,
      requestRecipientCount: totalAssignedRequests,
    },
  };
}

export async function backfillPendingRequestsForBloodBank(bloodBank) {
  const result = await syncCityRequestsForBloodBank(bloodBank._id);
  return result.newlyAssignedRequests;
}
