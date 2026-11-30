// Implements requester-owned request access and admin status/issue workflows.
import mongoose from "mongoose";
import BloodBank from "../models/BloodBank.js";
import BloodInventory, { BLOOD_GROUPS } from "../models/BloodInventory.js";
import BloodRequest, { REQUEST_STATUSES } from "../models/BloodRequest.js";
import RequestStatusHistory from "../models/RequestStatusHistory.js";
import { sortByExpiry } from "../utils/fefoHelper.js";
import { asyncHandler, HttpError, parseDate, parsePositiveInteger, requireText, validateBloodGroup } from "../utils/http.js";

const emergencyLevels = ["Normal", "Urgent", "Critical"];

async function getOwnedBloodBank(userId) {
  const bloodBank = await BloodBank.findOne({ adminUserId: userId });
  if (!bloodBank) throw new HttpError(403, "This admin account is not associated with a blood bank.");
  return bloodBank;
}

function assertObjectId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw new HttpError(400, `${label} is invalid.`);
}

function endOfDate(value, label) {
  const date = parseDate(value, label);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) date.setHours(23, 59, 59, 999);
  return date;
}

async function findRequestForUser(req, requestId) {
  assertObjectId(requestId, "Request ID");
  if (req.user.role === "requester") {
    return BloodRequest.findOne({ _id: requestId, requesterUserId: req.user._id });
  }
  const bank = await getOwnedBloodBank(req.user._id);
  return BloodRequest.findOne({ _id: requestId, bloodBankId: bank._id });
}

async function availableUnits(bloodBankId, bloodGroup, session) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const query = BloodInventory.find({
    bloodBankId,
    bloodGroup,
    status: "Available",
    quantity: { $gt: 0 },
    expiryDate: { $gte: today },
  });
  if (session) query.session(session);
  const stock = await query.select("quantity expiryDate");
  return stock.reduce((total, item) => total + item.quantity, 0);
}

export const createRequest = asyncHandler(async (req, res) => {
  const bloodBankId = req.body.bloodBankId;
  assertObjectId(bloodBankId, "Blood bank ID");
  const bloodBank = await BloodBank.findById(bloodBankId).select("_id");
  if (!bloodBank) throw new HttpError(404, "Blood bank not found.");

  const bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);
  const unitsRequested = parsePositiveInteger(req.body.unitsRequested, "Units requested");
  const emergencyLevel = req.body.emergencyLevel;
  if (!emergencyLevels.includes(emergencyLevel)) throw new HttpError(400, "Emergency level must be Normal, Urgent, or Critical.");
  const requiredDateTime = parseDate(req.body.requiredDateTime, "Required date and time");
  if (requiredDateTime <= new Date()) throw new HttpError(400, "Required date and time must be in the future.");
  const patientReferenceId = typeof req.body.patientReferenceId === "string" ? req.body.patientReferenceId.trim() : "";
  if (patientReferenceId.length > 60) throw new HttpError(400, "Patient reference ID must be 60 characters or fewer.");
  const notes = typeof req.body.notes === "string" ? req.body.notes.trim() : "";
  if (notes.length > 1000) throw new HttpError(400, "Notes must be 1000 characters or fewer.");

  const bloodRequest = await BloodRequest.create({
    requesterUserId: req.user._id,
    bloodBankId: bloodBank._id,
    patientReferenceId,
    bloodGroup,
    unitsRequested,
    emergencyLevel,
    requiredDateTime,
    notes,
  });
  await RequestStatusHistory.create({
    requestId: bloodRequest._id,
    status: "Pending",
    updatedByUserId: req.user._id,
    remarks: "Request submitted.",
  });
  res.status(201).json({ request: bloodRequest });
});

export const getRequests = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === "requester") {
    filter.requesterUserId = req.user._id;
  } else {
    const bank = await getOwnedBloodBank(req.user._id);
    filter.bloodBankId = bank._id;
  }
  if (req.query.status) {
    if (!REQUEST_STATUSES.includes(req.query.status)) throw new HttpError(400, "Request status is invalid.");
    filter.status = req.query.status;
  }
  if (req.query.bloodGroup) filter.bloodGroup = validateBloodGroup(req.query.bloodGroup, BLOOD_GROUPS);
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = parseDate(req.query.from, "From date");
    if (req.query.to) filter.createdAt.$lte = endOfDate(req.query.to, "To date");
    if (filter.createdAt.$gte && filter.createdAt.$lte && filter.createdAt.$gte > filter.createdAt.$lte) {
      throw new HttpError(400, "From date must be on or before the to date.");
    }
  }
  const limit = req.query.limit === undefined ? 50 : parsePositiveInteger(req.query.limit, "Limit");
  if (limit > 100) throw new HttpError(400, "Limit must be 100 or fewer.");
  const requests = await BloodRequest.find(filter).sort({ createdAt: -1 }).limit(limit);
  res.json({ requests });
});

export const getRequest = asyncHandler(async (req, res) => {
  const bloodRequest = await findRequestForUser(req, req.params.id);
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  const history = await RequestStatusHistory.find({ requestId: bloodRequest._id })
    .sort({ updatedAt: 1 })
    .populate("updatedByUserId", "name role");

  if (req.user.role === "requester") {
    return res.json({ request: bloodRequest, history });
  }

  const bank = await getOwnedBloodBank(req.user._id);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const eligibleUnits = await BloodInventory.find({
    bloodBankId: bank._id,
    bloodGroup: bloodRequest.bloodGroup,
    status: "Available",
    quantity: { $gt: 0 },
    expiryDate: { $gte: today },
  }).sort({ expiryDate: 1, createdAt: 1 });
  const stockAvailable = eligibleUnits.reduce((total, unit) => total + unit.quantity, 0);
  return res.json({
    request: bloodRequest,
    history,
    stockAvailable,
    fefoRecommendedUnits: sortByExpiry(eligibleUnits),
  });
});

export const updateRequestStatus = asyncHandler(async (req, res) => {
  const bank = await getOwnedBloodBank(req.user._id);
  assertObjectId(req.params.id, "Request ID");
  const bloodRequest = await BloodRequest.findOne({ _id: req.params.id, bloodBankId: bank._id });
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");

  const nextStatus = req.body.status;
  if (!REQUEST_STATUSES.includes(nextStatus)) throw new HttpError(400, "Request status is invalid.");
  const remarks = typeof req.body.remarks === "string" ? req.body.remarks.trim() : "";
  if (remarks.length > 1000) throw new HttpError(400, "Remarks must be 1000 characters or fewer.");
  const previousStatus = bloodRequest.status;
  let unitsApproved = bloodRequest.unitsApproved;

  if (previousStatus === "Pending" && nextStatus === "Approved") {
    unitsApproved = req.body.unitsApproved === undefined
      ? bloodRequest.unitsRequested
      : parsePositiveInteger(req.body.unitsApproved, "Units approved");
    if (unitsApproved !== bloodRequest.unitsRequested) {
      throw new HttpError(400, "Use Partially Approved when approving fewer than requested.");
    }
    if (await availableUnits(bank._id, bloodRequest.bloodGroup) < unitsApproved) {
      throw new HttpError(409, "There are not enough available units to approve this request.");
    }
  } else if (previousStatus === "Pending" && nextStatus === "Partially Approved") {
    unitsApproved = parsePositiveInteger(req.body.unitsApproved, "Units approved");
    if (unitsApproved >= bloodRequest.unitsRequested) {
      throw new HttpError(400, "Partial approval must be fewer units than requested.");
    }
    if (await availableUnits(bank._id, bloodRequest.bloodGroup) < unitsApproved) {
      throw new HttpError(409, "There are not enough available units for this partial approval.");
    }
  } else if (previousStatus === "Pending" && nextStatus === "Rejected") {
    unitsApproved = 0;
  } else if (["Approved", "Partially Approved"].includes(previousStatus) && nextStatus === "Ready for Collection") {
    if (unitsApproved <= 0) throw new HttpError(409, "Approve units before marking the request ready.");
    if (await availableUnits(bank._id, bloodRequest.bloodGroup) < unitsApproved) {
      throw new HttpError(409, "Available stock has changed. Review stock before marking the request ready.");
    }
  } else {
    throw new HttpError(409, "This request status transition is not allowed. Completing a request requires the confirm-issue endpoint.");
  }

  const historyEntry = await RequestStatusHistory.create({
    requestId: bloodRequest._id,
    status: nextStatus,
    updatedByUserId: req.user._id,
    remarks,
  });
  let updatedRequest;
  try {
    updatedRequest = await BloodRequest.findOneAndUpdate(
      { _id: bloodRequest._id, bloodBankId: bank._id, status: previousStatus },
      { $set: { status: nextStatus, unitsApproved } },
      { new: true, runValidators: true },
    );
    if (!updatedRequest) throw new HttpError(409, "Request status changed during review. Reload the request and retry.");
  } catch (error) {
    await RequestStatusHistory.deleteOne({ _id: historyEntry._id });
    throw error;
  }
  res.json({ request: updatedRequest });
});

export const confirmBloodIssue = asyncHandler(async (req, res) => {
  const bank = await getOwnedBloodBank(req.user._id);
  assertObjectId(req.params.id, "Request ID");
  if (req.body.confirmIssue !== true) throw new HttpError(400, "Explicit issue confirmation is required.");
  const remarks = typeof req.body.remarks === "string" ? req.body.remarks.trim() : "";
  if (remarks.length > 1000) throw new HttpError(400, "Remarks must be 1000 characters or fewer.");

  const session = await mongoose.startSession();
  let completedRequest;
  try {
    await session.withTransaction(async () => {
      const bloodRequest = await BloodRequest.findOne({ _id: req.params.id, bloodBankId: bank._id }).session(session);
      if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
      if (bloodRequest.status !== "Ready for Collection") {
        throw new HttpError(409, "Only requests marked Ready for Collection can be issued.");
      }
      if (bloodRequest.unitsApproved <= 0) throw new HttpError(409, "There are no approved units to issue.");

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const units = sortByExpiry(await BloodInventory.find({
        bloodBankId: bank._id,
        bloodGroup: bloodRequest.bloodGroup,
        status: "Available",
        quantity: { $gt: 0 },
        expiryDate: { $gte: today },
      }).session(session));
      const totalAvailable = units.reduce((total, unit) => total + unit.quantity, 0);
      if (totalAvailable < bloodRequest.unitsApproved) {
        throw new HttpError(409, "Available stock has changed; issue was not recorded. Review stock and the request.");
      }

      let unitsRemaining = bloodRequest.unitsApproved;
      for (const unit of units) {
        if (unitsRemaining === 0) break;
        const quantityToIssue = Math.min(unitsRemaining, unit.quantity);
        const nextQuantity = unit.quantity - quantityToIssue;
        const result = await BloodInventory.updateOne(
          { _id: unit._id, quantity: { $gte: quantityToIssue }, status: "Available" },
          { $inc: { quantity: -quantityToIssue }, ...(nextQuantity === 0 ? { $set: { status: "Issued" } } : {}) },
          { session },
        );
        if (result.modifiedCount !== 1) throw new HttpError(409, "Stock changed during issue confirmation; no changes were saved.");
        unitsRemaining -= quantityToIssue;
      }

      bloodRequest.status = "Completed";
      await bloodRequest.save({ session });
      await RequestStatusHistory.create([{
        requestId: bloodRequest._id,
        status: "Completed",
        updatedByUserId: req.user._id,
        remarks: remarks || `Admin confirmed issue of ${bloodRequest.unitsApproved} units using FEFO.`,
      }], { session });
      completedRequest = bloodRequest;
    });
  } finally {
    await session.endSession();
  }
  res.json({ request: completedRequest, message: "Issue confirmed and inventory updated using FEFO." });
});
