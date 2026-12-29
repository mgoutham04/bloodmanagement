// Implements requester-owned request access and admin request status workflows.
import mongoose from "mongoose";
import BloodBank from "../models/BloodBank.js";
import BloodInventory, {
  BLOOD_GROUPS,
  BLOOD_PRODUCT_TYPES,
  UNIT_OF_MEASURES,
} from "../models/BloodInventory.js";
import BloodRequest, { REQUEST_PRIORITIES, REQUEST_STATUSES } from "../models/BloodRequest.js";
import Notification from "../models/Notification.js";
import RequestAllocation from "../models/RequestAllocation.js";
import RequestRecipient, { RECIPIENT_STATUSES } from "../models/RequestRecipient.js";
import RequestStatusHistory from "../models/RequestStatusHistory.js";
import { ensureRequestRecipientAssignments } from "../services/requestRecipientService.js";
import { emitUserNotification } from "../socket.js";
import { asyncHandler, HttpError, parseDate, parsePositiveInteger, requireText, validateBloodGroup } from "../utils/http.js";
import { normalizeCity, normalizedCityExpression } from "../utils/city.js";

async function getOwnedBloodBank(userId) {
  const bloodBank = await BloodBank.findOne({ adminUserId: userId });
  if (!bloodBank) throw new HttpError(403, "This admin account is not associated with a blood bank.");
  return bloodBank;
}

async function getEligibleBloodBank(userId) {
  const bloodBank = await getOwnedBloodBank(userId);
  const complete = [bloodBank.name, bloodBank.city, bloodBank.state, bloodBank.pincode, bloodBank.address, bloodBank.phone]
    .every((value) => typeof value === "string" && value.trim());
  if (!complete || !bloodBank.isActive) {
    throw new HttpError(403, "Complete your blood bank profile before receiving city requests.");
  }
  if (!bloodBank.isVerified) throw new HttpError(403, "Save your complete blood bank profile to enable request access.");
  return bloodBank;
}

function endOfDate(value, label) {
  const date = parseDate(value, label);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) date.setHours(23, 59, 59, 999);
  return date;
}

function requestIdentifierFilter(value) {
  const conditions = [{ requestId: value }];
  if (mongoose.isValidObjectId(value)) conditions.unshift({ _id: value });
  return { $or: conditions };
}

function recipientForBank(bloodRequest, bankId) {
  return bloodRequest.recipients.find((recipient) => recipient.bloodBankId.toString() === bankId.toString());
}

function requestForBank(bloodRequest, bankId, assignedRecipient) {
  const {
    _id,
    requestId,
    city,
    hospitalName,
    contactPhone,
    hospitalAddress,
    doctorOrHospitalReferenceNumber,
    additionalNotes,
    patientReferenceId,
    productType,
    bloodGroup,
    quantityRequested,
    unitOfMeasure,
    priorityLevel,
    requiredDateTime,
    broadcastStatus,
    broadcastedAt,
    createdAt,
    updatedAt,
  } = bloodRequest.toObject();
  const embeddedRecipient = recipientForBank(bloodRequest, bankId);
  return {
    _id,
    requestId,
    city,
    hospitalName,
    hospitalAddress,
    doctorOrHospitalReferenceNumber,
    additionalNotes,
    patientReferenceId,
    productType,
    bloodGroup,
    quantityRequested,
    quantityApproved: embeddedRecipient?.quantityApproved ?? assignedRecipient?.offeredQuantity ?? 0,
    recipientStatus: assignedRecipient?.recipientStatus,
    unitOfMeasure,
    priorityLevel,
    requiredDateTime,
    broadcastStatus,
    broadcastedAt,
    status: embeddedRecipient?.status ?? "Pending",
    adminRemarks: embeddedRecipient?.adminRemarks ?? assignedRecipient?.adminRemarks ?? "",
    createdAt,
    updatedAt,
    bloodBankId: embeddedRecipient?.bloodBankId ?? assignedRecipient?.bloodBankId ?? bankId,
  };
}

function aggregateRequestStatus(recipients, quantityRequested) {
  const approvedQuantity = recipients.reduce((total, recipient) => total + recipient.quantityApproved, 0);
  const approvedRecipients = recipients.filter(({ quantityApproved: quantity }) => quantity > 0);
  if (approvedRecipients.length > 0 && approvedRecipients.every(({ status }) => status === "Completed")) return "Completed";
  if (recipients.some(({ status }) => status === "Reserved")) return "Reserved";
  if (recipients.some(({ status }) => status === "Ready for Collection")) return "Ready for Collection";
  if (approvedQuantity >= quantityRequested) {
    return "Approved";
  }
  if (approvedQuantity > 0) return "Partially Approved";
  if (recipients.some(({ status }) => status === "Under Review")) return "Under Review";
  if (recipients.some(({ status }) => status === "Pending")) return "Pending";
  if (recipients.length > 0 && recipients.every(({ status }) => status === "Cancelled")) return "Cancelled";
  return "Rejected";
}

function recipientStatusForRequestStatus(status) {
  const statuses = {
    Pending: "New",
    "Under Review": "Viewed",
    "Partially Approved": "Partially Available",
    Approved: "Available",
    "Ready for Collection": "Offer Selected",
    Rejected: "Not Available",
    Completed: "Closed",
    Cancelled: "Closed",
  };
  return statuses[status];
}

function validateProductType(value) {
  if (!BLOOD_PRODUCT_TYPES.includes(value)) throw new HttpError(400, "Blood product type is invalid.");
  return value;
}

async function availableQuantity(bloodBankId, productType, bloodGroup, unitOfMeasure) {
  const stock = await BloodInventory.find({
    bloodBankId,
    productType,
    bloodGroup,
    unitOfMeasure,
    $or: [
      { storageStatus: "Available" },
      { storageStatus: "Reserved", reservedQuantity: { $gt: 0 } },
    ],
    quantity: { $gt: 0 },
  }).select("quantity reservedQuantity");
  return stock.reduce((total, item) => total + Math.max(0, item.quantity - (item.reservedQuantity ?? 0)), 0);
}

export const createRequest = asyncHandler(async (req, res) => {
  const city = normalizeCity(requireText(req.body.city, "Hospital city", 100));
  const state = typeof req.body.state === "string" ? req.body.state.trim() : "";
  const pincode = typeof req.body.pincode === "string" ? req.body.pincode.trim() : "";
  if (state.length > 100) throw new HttpError(400, "State must be 100 characters or fewer.");
  if (pincode.length > 20) throw new HttpError(400, "Pincode must be 20 characters or fewer.");
  const productType = validateProductType(req.body.productType);
  const hospitalName = requireText(req.body.hospitalName, "Hospital name", 160);
  const hospitalAddress = typeof req.body.hospitalAddress === "string" ? req.body.hospitalAddress.trim() : "";
  const doctorOrHospitalReferenceNumber = typeof req.body.doctorOrHospitalReferenceNumber === "string"
    ? req.body.doctorOrHospitalReferenceNumber.trim()
    : "";
  const additionalNotes = typeof req.body.additionalNotes === "string" ? req.body.additionalNotes.trim() : "";
  if (hospitalAddress.length > 300) throw new HttpError(400, "Hospital address must be 300 characters or fewer.");
  if (doctorOrHospitalReferenceNumber.length > 100) throw new HttpError(400, "Hospital reference number must be 100 characters or fewer.");
  if (additionalNotes.length > 500) throw new HttpError(400, "Additional notes must be 500 characters or fewer.");
  const contactPhone = requireText(req.body.contactPhone, "Contact phone", 30);
  if (!/^\+?[0-9\s().-]{7,30}$/.test(contactPhone)) {
    throw new HttpError(400, "Enter a valid contact phone number.");
  }
  const bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);
  const quantityRequested = parsePositiveInteger(req.body.quantityRequested, "Quantity requested");
  const unitOfMeasure = req.body.unitOfMeasure;
  if (!UNIT_OF_MEASURES.includes(unitOfMeasure)) throw new HttpError(400, "Unit of measure is invalid.");
  const priorityLevel = req.body.priorityLevel ?? "Normal";
  if (!REQUEST_PRIORITIES.includes(priorityLevel)) throw new HttpError(400, "Priority level must be Normal, Urgent, or Critical.");
  const requiredDateTime = parseDate(req.body.requiredDateTime, "Required date and time");
  if (requiredDateTime <= new Date()) throw new HttpError(400, "Required date and time must be in the future.");
  const patientReferenceId = typeof req.body.patientReferenceId === "string" ? req.body.patientReferenceId.trim() : "";
  if (patientReferenceId.length > 60) throw new HttpError(400, "Patient reference ID must be 60 characters or fewer.");

  const bloodRequest = await BloodRequest.create({
    requesterUserId: req.user._id,
    city,
    state,
    pincode,
    hospitalName,
    hospitalAddress,
    doctorOrHospitalReferenceNumber,
    additionalNotes,
    patientReferenceId,
    contactPhone,
    productType,
    bloodGroup,
    quantityRequested,
    unitOfMeasure,
    priorityLevel,
    requiredDateTime,
  });
  const bloodBanks = await BloodBank.find({
    isActive: true,
    isVerified: true,
    $expr: { $eq: [normalizedCityExpression("$city"), city] },
  }).select("_id adminUserId city");
  let savedRequest = bloodRequest;
  if (bloodBanks.length > 0) {
    await ensureRequestRecipientAssignments(bloodBanks, [bloodRequest]);
    const broadcastedAt = new Date();
    await BloodRequest.updateOne(
      { _id: bloodRequest._id },
      { $set: { broadcastStatus: "Broadcasted", broadcastedAt } },
    );
    savedRequest = await BloodRequest.findById(bloodRequest._id);
    const notifications = await Notification.insertMany(bloodBanks.map(({ adminUserId }) => ({
      userId: adminUserId,
      requestId: bloodRequest._id,
      type: "request-broadcast",
      title: "New city request",
      message: "New blood product request in your city.",
    })));
    for (const notification of notifications) {
      emitUserNotification(notification.userId, notification);
    }
  }
  await RequestStatusHistory.create({
    requestId: bloodRequest._id,
    status: "Pending",
    updatedByUserId: req.user._id,
    remarks: `Request submitted for distribution in ${city}.`,
  });
  res.status(201).json({ request: savedRequest, recipientCount: bloodBanks.length });
});

export const cancelRequest = asyncHandler(async (req, res) => {
  let cancellationReason;
  if (req.body.cancellationReason !== undefined) {
    if (typeof req.body.cancellationReason !== "string" || req.body.cancellationReason.trim().length > 500) {
      throw new HttpError(400, "Cancellation reason must be 500 characters or fewer.");
    }
    cancellationReason = req.body.cancellationReason.trim();
  }

  const cancelledAt = new Date();
  const update = {
    status: "Cancelled",
    broadcastStatus: "Closed",
    cancelledAt,
    cancelledBy: req.user._id,
    "recipients.$[].status": "Cancelled",
  };
  if (cancellationReason) update.cancellationReason = cancellationReason;

  const session = await mongoose.startSession();
  let bloodRequest;
  try {
    await session.withTransaction(async () => {
      bloodRequest = await BloodRequest.findOneAndUpdate(
        {
          $and: [
            requestIdentifierFilter(req.params.id),
            { requesterUserId: req.user._id, status: "Pending" },
          ],
        },
        { $set: update },
        { new: true, runValidators: true, session },
      );
      if (!bloodRequest) return;

      await RequestRecipient.updateMany(
        { requestId: bloodRequest._id },
        {
          $set: {
            recipientStatus: "Cancelled",
            closedBy: req.user._id,
            closedAt: cancelledAt,
          },
        },
        { runValidators: true, session },
      );
      await RequestStatusHistory.create([{
        requestId: bloodRequest._id,
        status: "Cancelled",
        updatedByUserId: req.user._id,
        remarks: cancellationReason || "",
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  if (!bloodRequest) {
    const ownedRequest = await BloodRequest.findOne({
      $and: [requestIdentifierFilter(req.params.id), { requesterUserId: req.user._id }],
    }).select("_id status");
    if (!ownedRequest) throw new HttpError(404, "Blood request not found.");
    throw new HttpError(409, "Only pending requests can be cancelled.");
  }

  res.json({ request: bloodRequest });
});

export const getRequests = asyncHandler(async (req, res) => {
  const filter = {};
  let bank;
  let assignments = [];
  if (req.query.status && !REQUEST_STATUSES.includes(req.query.status)) {
    throw new HttpError(400, "Request status is invalid.");
  }
  if (req.user.role === "requester") {
    filter.requesterUserId = req.user._id;
    if (req.query.status) filter.status = req.query.status;
  } else {
    bank = await getEligibleBloodBank(req.user._id);
    let recipientFilter = { bloodBankId: bank._id };
    if (req.query.recipientStatuses !== undefined) {
      if (typeof req.query.recipientStatuses !== "string") {
        throw new HttpError(400, "Recipient statuses must be a comma-separated list.");
      }
      const recipientStatuses = req.query.recipientStatuses.split(",").map((status) => status.trim());
      if (recipientStatuses.some((status) => !RECIPIENT_STATUSES.includes(status))) {
        throw new HttpError(400, "One or more recipient statuses are invalid.");
      }
      recipientFilter = { ...recipientFilter, recipientStatus: { $in: recipientStatuses } };
    }
    assignments = await RequestRecipient.find(recipientFilter)
      .select("requestId recipientStatus offeredQuantity unitOfMeasure adminRemarks respondedBy respondedAt offerSelectedBy offerSelectedAt closedBy closedAt createdAt updatedAt");
    if (assignments.length === 0) return res.json({ requests: [] });
    filter._id = { $in: assignments.map(({ requestId }) => requestId) };
    if (req.query.status) {
      filter.recipients = { $elemMatch: { bloodBankId: bank._id, status: req.query.status } };
    }
  }
  if (req.query.productType) filter.productType = validateProductType(req.query.productType);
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
  let requests = await BloodRequest.find(filter).sort({ createdAt: -1 }).limit(limit);
  if (req.user.role === "admin") {
    const assignmentByRequest = new Map(assignments.map((recipient) => [recipient.requestId.toString(), recipient]));
    requests = requests.map((request) => ({
      ...requestForBank(request, bank._id, assignmentByRequest.get(request._id.toString())),
      recipient: assignmentByRequest.get(request._id.toString()),
    }));
  } else {
    requests = requests.map((request) => ({
      ...request.toObject(),
      recipients: request.recipients.map((recipient) => ({
        ...recipient.toObject(),
        bloodBankId: recipient.bloodBankId.toString(),
      })),
    }));
  }
  res.json({ requests });
});

export const getRequestOffers = asyncHandler(async (req, res) => {
  const bloodRequests = await BloodRequest.find({ requesterUserId: req.user._id })
    .select("_id requestId city productType bloodGroup quantityRequested unitOfMeasure priorityLevel requiredDateTime broadcastStatus broadcastedAt selectedOfferId selectedBloodBankId createdAt updatedAt")
    .sort({ createdAt: -1 })
    .limit(100);
  if (bloodRequests.length === 0) return res.json({ requests: [] });

  const requestsById = new Map(bloodRequests.map((request) => [request._id.toString(), request]));
  const recipients = await RequestRecipient.find({
    requestId: { $in: bloodRequests.map(({ _id }) => _id) },
  })
    .populate("bloodBankId", "name city isActive isVerified")
    .sort({ createdAt: 1 });
  const offersByRequest = new Map();
  for (const recipient of recipients) {
    const request = requestsById.get(recipient.requestId.toString());
    const bloodBank = recipient.bloodBankId;
    if (!request || !bloodBank
      || normalizeCity(recipient.city) !== normalizeCity(request.city)
      || normalizeCity(bloodBank.city) !== normalizeCity(request.city)) continue;

    const offers = offersByRequest.get(request._id.toString()) ?? [];
    offers.push({
      offerId: recipient._id,
      bloodBankId: bloodBank._id,
      bloodBankName: bloodBank.name,
      city: bloodBank.city,
      isEligible: bloodBank.isActive && bloodBank.isVerified,
      offeredQuantity: recipient.offeredQuantity,
      unitOfMeasure: recipient.unitOfMeasure,
      recipientStatus: recipient.recipientStatus,
      expectedCollectionTime: recipient.expectedCollectionTime,
      adminRemarks: recipient.adminRemarks,
      respondedAt: recipient.respondedAt,
      createdAt: recipient.createdAt,
      updatedAt: recipient.updatedAt,
      offerSelectedAt: recipient.offerSelectedAt,
      closedAt: recipient.closedAt,
      isSelected: request.selectedOfferId?.toString() === recipient._id.toString(),
    });
    offersByRequest.set(request._id.toString(), offers);
  }

  res.json({
    requests: bloodRequests.map((request) => ({
      requestId: request._id,
      displayRequestId: request.requestId,
      city: request.city,
      productType: request.productType,
      bloodGroup: request.bloodGroup,
      quantityRequested: request.quantityRequested,
      unitOfMeasure: request.unitOfMeasure,
      priorityLevel: request.priorityLevel,
      requiredDateTime: request.requiredDateTime,
      broadcastStatus: request.broadcastStatus,
      selectedBloodBankId: request.selectedBloodBankId,
      selectedOfferId: request.selectedOfferId,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      broadcastedAt: request.broadcastedAt,
      offers: offersByRequest.get(request._id.toString()) ?? [],
    })),
  });
});

export const selectRequestOffer = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.requestId) || !mongoose.isValidObjectId(req.params.offerId)) {
    throw new HttpError(400, "Request or offer ID is invalid.");
  }
  const bloodRequest = await BloodRequest.findOne({
    _id: req.params.requestId,
    requesterUserId: req.user._id,
  }).select("_id requestId city broadcastStatus");
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  if (bloodRequest.broadcastStatus !== "Broadcasted") {
    throw new HttpError(409, "This request is no longer accepting offer selections.");
  }

  const recipient = await RequestRecipient.findOne({
    _id: req.params.offerId,
    requestId: bloodRequest._id,
    recipientStatus: { $in: ["Available", "Partially Available"] },
    offeredQuantity: { $gt: 0 },
  }).select("_id bloodBankId");
  if (!recipient) throw new HttpError(409, "This offer is no longer available for selection.");
  const bloodBank = await BloodBank.findById(recipient.bloodBankId).select("adminUserId city isActive isVerified");
  if (!bloodBank
    || normalizeCity(bloodBank.city) !== normalizeCity(bloodRequest.city)
    || !bloodBank.isActive
    || !bloodBank.isVerified) {
    throw new HttpError(409, "The blood bank for this offer is no longer available in the request city.");
  }

  const selectedRequest = await BloodRequest.findOneAndUpdate(
    {
      _id: bloodRequest._id,
      requesterUserId: req.user._id,
      broadcastStatus: "Broadcasted",
      $or: [{ selectedOfferId: { $exists: false } }, { selectedOfferId: null }],
    },
    {
      $set: {
        selectedBloodBankId: recipient.bloodBankId,
        selectedOfferId: recipient._id,
        broadcastStatus: "Closed",
      },
    },
    { new: true, runValidators: true },
  );
  if (!selectedRequest) throw new HttpError(409, "Another offer has already been selected for this request.");

  const selectedRecipient = await RequestRecipient.findOneAndUpdate(
    {
      _id: recipient._id,
      requestId: bloodRequest._id,
      recipientStatus: { $in: ["Available", "Partially Available"] },
    },
    {
      $set: {
        recipientStatus: "Offer Selected",
        offerSelectedBy: req.user._id,
        offerSelectedAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  );
  if (!selectedRecipient) throw new HttpError(409, "This offer changed while it was being selected.");
  await RequestRecipient.updateMany(
    { requestId: bloodRequest._id, _id: { $ne: recipient._id } },
    { $set: { recipientStatus: "Closed", closedBy: req.user._id, closedAt: new Date() } },
  );
  const notification = await Notification.create({
    userId: bloodBank.adminUserId,
    requestId: bloodRequest._id,
    type: "offer-selected",
    title: "Your blood offer was selected",
    message: "Your offer was selected. Please verify and reserve the product.",
  });
  emitUserNotification(notification.userId, notification);

  res.json({
    requestId: selectedRequest._id,
    displayRequestId: selectedRequest.requestId,
    selectedOfferId: selectedRecipient._id,
    selectedBloodBankId: selectedRecipient.bloodBankId,
    broadcastStatus: selectedRequest.broadcastStatus,
    recipientStatus: selectedRecipient.recipientStatus,
    offerSelectedBy: selectedRecipient.offerSelectedBy,
    offerSelectedAt: selectedRecipient.offerSelectedAt,
  });
});

export const getIncomingCityRequests = asyncHandler(async (req, res) => {
  const recipientFilter = { recipientStatus: { $ne: "Cancelled" } };
  const requestFilter = {};
  let cancelledRecipientFilter = false;

  if (req.query.productType) requestFilter.productType = validateProductType(req.query.productType);
  if (req.query.bloodGroup) requestFilter.bloodGroup = validateBloodGroup(req.query.bloodGroup, BLOOD_GROUPS);
  if (req.query.priorityLevel) {
    if (!REQUEST_PRIORITIES.includes(req.query.priorityLevel)) throw new HttpError(400, "Priority level is invalid.");
    requestFilter.priorityLevel = req.query.priorityLevel;
  }
  if (req.query.recipientStatus) {
    if (!RECIPIENT_STATUSES.includes(req.query.recipientStatus)) throw new HttpError(400, "Recipient status is invalid.");
    if (req.query.recipientStatus === "Cancelled") cancelledRecipientFilter = true;
    else recipientFilter.recipientStatus = req.query.recipientStatus;
  }
  if (req.query.from || req.query.to) {
    requestFilter.requiredDateTime = {};
    if (req.query.from) requestFilter.requiredDateTime.$gte = parseDate(req.query.from, "From date");
    if (req.query.to) requestFilter.requiredDateTime.$lte = endOfDate(req.query.to, "To date");
    if (requestFilter.requiredDateTime.$gte
      && requestFilter.requiredDateTime.$lte
      && requestFilter.requiredDateTime.$gte > requestFilter.requiredDateTime.$lte) {
      throw new HttpError(400, "From date must be on or before the to date.");
    }
  }
  const limit = req.query.limit === undefined ? 100 : parsePositiveInteger(req.query.limit, "Limit");
  if (limit > 100) throw new HttpError(400, "Limit must be 100 or fewer.");

  const bank = await getEligibleBloodBank(req.user._id);
  if (cancelledRecipientFilter) return res.json({ requests: [] });
  const recipients = await RequestRecipient.find({
    ...recipientFilter,
    bloodBankId: bank._id,
  }).select("requestId recipientStatus offeredQuantity unitOfMeasure adminRemarks respondedBy respondedAt createdAt updatedAt");
  if (recipients.length === 0) return res.json({ requests: [] });

  const bloodRequests = await BloodRequest.find({
    ...requestFilter,
    status: { $ne: "Cancelled" },
    _id: { $in: recipients.map(({ requestId }) => requestId) },
  })
    .select("_id requestId hospitalName patientReferenceId city productType bloodGroup quantityRequested unitOfMeasure priorityLevel requiredDateTime createdAt updatedAt broadcastedAt")
    .sort({ requiredDateTime: 1 })
    .limit(limit);
  const recipientByRequest = new Map(recipients.map((recipient) => [recipient.requestId.toString(), recipient]));
  const requests = bloodRequests.map((bloodRequest) => {
    const recipient = recipientByRequest.get(bloodRequest._id.toString());
    return {
      recipientId: recipient._id,
      _id: bloodRequest._id,
      requestId: bloodRequest.requestId,
      hospitalName: bloodRequest.hospitalName,
      city: bloodRequest.city,
      productType: bloodRequest.productType,
      bloodGroup: bloodRequest.bloodGroup,
      quantityRequested: bloodRequest.quantityRequested,
      unitOfMeasure: bloodRequest.unitOfMeasure,
      priorityLevel: bloodRequest.priorityLevel,
      requiredDateTime: bloodRequest.requiredDateTime,
      createdAt: bloodRequest.createdAt,
      updatedAt: bloodRequest.updatedAt,
      broadcastedAt: bloodRequest.broadcastedAt,
      patientReferenceId: bloodRequest.patientReferenceId,
      recipientStatus: recipient.recipientStatus,
      offeredQuantity: recipient.offeredQuantity,
      adminRemarks: recipient.adminRemarks,
      respondedBy: recipient.respondedBy,
      respondedAt: recipient.respondedAt,
      createdAt: recipient.createdAt,
      updatedAt: recipient.updatedAt,
    };
  });
  res.json({ requests });
});

export const getIncomingCityRequest = asyncHandler(async (req, res) => {
  const bank = await getEligibleBloodBank(req.user._id);
  const recipient = await RequestRecipient.findOne({
    _id: req.params.recipientId,
    bloodBankId: bank._id,
  }).select("requestId recipientStatus offeredQuantity unitOfMeasure adminRemarks expectedCollectionTime respondedBy respondedAt offerSelectedBy offerSelectedAt closedBy closedAt createdAt updatedAt");
  if (!recipient || recipient.recipientStatus === "Cancelled") throw new HttpError(404, "Incoming request was not found for this blood bank.");

  const bloodRequest = await BloodRequest.findById(recipient.requestId)
    .select("_id requestId hospitalName patientReferenceId city productType bloodGroup quantityRequested unitOfMeasure priorityLevel requiredDateTime createdAt updatedAt broadcastedAt status");
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  if (bloodRequest.status === "Cancelled") throw new HttpError(404, "Incoming request was not found for this blood bank.");
  const stockAvailable = await availableQuantity(
    bank._id,
    bloodRequest.productType,
    bloodRequest.bloodGroup,
    bloodRequest.unitOfMeasure,
  );
  res.json({
    request: {
      _id: bloodRequest._id,
      requestId: bloodRequest.requestId,
      hospitalName: bloodRequest.hospitalName,
      patientReferenceId: bloodRequest.patientReferenceId,
      city: bloodRequest.city,
      productType: bloodRequest.productType,
      bloodGroup: bloodRequest.bloodGroup,
      quantityRequested: bloodRequest.quantityRequested,
      unitOfMeasure: bloodRequest.unitOfMeasure,
      priorityLevel: bloodRequest.priorityLevel,
      requiredDateTime: bloodRequest.requiredDateTime,
      createdAt: bloodRequest.createdAt,
      updatedAt: bloodRequest.updatedAt,
      broadcastedAt: bloodRequest.broadcastedAt,
    },
    recipient,
    stockAvailable,
  });
});

export const respondToIncomingCityRequest = asyncHandler(async (req, res) => {
  const bank = await getEligibleBloodBank(req.user._id);
  const recipient = await RequestRecipient.findOne({
    _id: req.params.recipientId,
    bloodBankId: bank._id,
  });
  if (!recipient) throw new HttpError(404, "Incoming request was not found for this blood bank.");
  if (recipient.recipientStatus === "Cancelled") throw new HttpError(404, "Incoming request was not found for this blood bank.");

  const bloodRequest = await BloodRequest.findById(recipient.requestId)
    .select("city quantityRequested unitOfMeasure broadcastStatus requesterUserId");
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  if (bloodRequest.broadcastStatus === "Closed") throw new HttpError(409, "This request broadcast is closed.");

  const recipientStatus = req.body.recipientStatus;
  const responseStatuses = ["Available", "Partially Available", "Not Available"];
  if (!responseStatuses.includes(recipientStatus)) {
    throw new HttpError(400, "Choose Available, Partially Available, or Not Available.");
  }

  const requiresOffer = recipientStatus !== "Not Available";
  const offeredQuantity = requiresOffer
    ? parsePositiveInteger(req.body.offeredQuantity, "Offered quantity")
    : 0;
  const unitOfMeasure = requiresOffer ? req.body.unitOfMeasure : bloodRequest.unitOfMeasure;
  if (!UNIT_OF_MEASURES.includes(unitOfMeasure)) throw new HttpError(400, "Unit of measure is invalid.");
  let adminRemarks = "";
  if (requiresOffer) {
    adminRemarks = requireText(req.body.adminRemarks, "Admin remarks", 1000);
  } else if (req.body.adminRemarks !== undefined) {
    if (typeof req.body.adminRemarks !== "string" || req.body.adminRemarks.trim().length > 1000) {
      throw new HttpError(400, "Admin remarks must be 1000 characters or fewer.");
    }
    adminRemarks = req.body.adminRemarks.trim();
  }

  let expectedCollectionTime;
  if (requiresOffer && req.body.expectedCollectionTime) {
    expectedCollectionTime = parseDate(req.body.expectedCollectionTime, "Expected collection time");
  }
  const update = {
    $set: {
      recipientStatus,
      offeredQuantity,
      unitOfMeasure,
      adminRemarks,
      respondedBy: req.user._id,
      respondedAt: new Date(),
    },
    $unset: { expectedCollectionTime: 1 },
  };
  if (expectedCollectionTime) update.$set.expectedCollectionTime = expectedCollectionTime;

  const updatedRecipient = await RequestRecipient.findOneAndUpdate(
    {
      _id: recipient._id,
      bloodBankId: bank._id,
      recipientStatus: { $nin: ["Offer Selected", "Closed", "Cancelled"] },
    },
    update,
    { new: true, runValidators: true },
  );
  if (!updatedRecipient) throw new HttpError(409, "This request response changed. Reload and try again.");
  await BloodRequest.updateOne(
    { _id: bloodRequest._id, requesterUserId: bloodRequest.requesterUserId },
    { $set: { adminRemarks } },
  );
  const notification = await Notification.create({
    userId: bloodRequest.requesterUserId,
    requestId: bloodRequest._id,
    type: "request-response",
    title: "A blood bank responded",
    message: "A blood bank has responded to your request.",
  });
  emitUserNotification(notification.userId, notification);
  res.json({ recipient: updatedRecipient });
});

export const getRequest = asyncHandler(async (req, res) => {
  let bank;
  const query = { $and: [requestIdentifierFilter(req.params.id)] };
  if (req.user.role === "requester") {
    query.$and.push({ requesterUserId: req.user._id });
  } else {
    bank = await getEligibleBloodBank(req.user._id);
  }
  const bloodRequest = await BloodRequest.findOne(query);
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  const assignedRecipient = bank
    ? await RequestRecipient.findOne({ requestId: bloodRequest._id, bloodBankId: bank._id })
      .select("recipientStatus offeredQuantity unitOfMeasure adminRemarks expectedCollectionTime respondedBy respondedAt offerSelectedBy offerSelectedAt closedBy closedAt createdAt updatedAt")
    : null;
  if (bank && !assignedRecipient) throw new HttpError(404, "Blood request not found.");
  const historyFilter = { requestId: bloodRequest._id };
  if (bank) historyFilter.$or = [{ bloodBankId: bank._id }, { bloodBankId: null }];
  const history = await RequestStatusHistory.find(historyFilter)
    .sort({ updatedAt: 1 })
    .populate("updatedByUserId", "name role");

  if (req.user.role === "requester") {
    return res.json({ request: bloodRequest, history });
  }

  const recipient = assignedRecipient;
  const request = requestForBank(bloodRequest, bank._id, assignedRecipient);
  const stockAvailable = await availableQuantity(
    bank._id,
    request.productType,
    request.bloodGroup,
    request.unitOfMeasure,
  );
  return res.json({
    request,
    ...(recipient ? { recipient } : {}),
    history,
    stockAvailable,
  });
});

async function reserveRequestInventory({ bloodRequest, bank, quantity, userId, session }) {
  let remaining = quantity;
  const inventory = await BloodInventory.find({
    bloodBankId: bank._id,
    productType: bloodRequest.productType,
    bloodGroup: bloodRequest.bloodGroup,
    unitOfMeasure: bloodRequest.unitOfMeasure,
    $or: [
      { storageStatus: "Available" },
      { storageStatus: "Reserved", reservedQuantity: { $gt: 0 } },
    ],
    quantity: { $gt: 0 },
  }).sort({ expiryDate: 1, _id: 1 }).session(session);

  for (const item of inventory) {
    if (remaining === 0) break;
    const available = Math.max(0, item.quantity - (item.reservedQuantity ?? 0));
    const allocatedQuantity = Math.min(available, remaining);
    if (allocatedQuantity === 0) continue;

    const reservedItem = await BloodInventory.findOneAndUpdate(
      {
        _id: item._id,
        bloodBankId: bank._id,
        $or: [
          { storageStatus: "Available" },
          { storageStatus: "Reserved", reservedQuantity: { $gt: 0 } },
        ],
        $expr: {
          $gte: [
            { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
            allocatedQuantity,
          ],
        },
      },
      {
        $inc: { reservedQuantity: allocatedQuantity },
        $set: { storageStatus: "Reserved" },
      },
      { new: true, runValidators: true, session },
    );
    if (!reservedItem) continue;

    await RequestAllocation.create([{
      requestId: bloodRequest._id,
      bloodBankId: bank._id,
      inventoryId: item._id,
      allocatedQuantity,
      allocatedBy: userId,
      allocationStatus: "Reserved",
    }], { session });
    remaining -= allocatedQuantity;
  }

  if (remaining > 0) {
    throw new HttpError(409, "Available inventory changed. Refresh the request and retry reservation.");
  }
}

async function issueReservedInventory({ requestId, bank, userId, session }) {
  const allocations = await RequestAllocation.find({
    requestId,
    bloodBankId: bank._id,
    allocationStatus: "Reserved",
  }).session(session);
  if (allocations.length === 0) throw new HttpError(409, "No reserved inventory is available to issue.");

  for (const allocation of allocations) {
    const item = await BloodInventory.findOne({
      _id: allocation.inventoryId,
      bloodBankId: bank._id,
      storageStatus: "Reserved",
      quantity: { $gte: allocation.allocatedQuantity },
      reservedQuantity: { $gte: allocation.allocatedQuantity },
    }).session(session);
    if (!item) throw new HttpError(409, "Reserved inventory changed. Refresh the request before issuing.");

    const nextQuantity = item.quantity - allocation.allocatedQuantity;
    const nextReservedQuantity = (item.reservedQuantity ?? 0) - allocation.allocatedQuantity;
    const nextStorageStatus = nextQuantity === 0
      ? "Issued"
      : nextReservedQuantity > 0 ? "Reserved" : "Available";
    const updatedItem = await BloodInventory.findOneAndUpdate(
      {
        _id: item._id,
        bloodBankId: bank._id,
        storageStatus: "Reserved",
        quantity: { $gte: allocation.allocatedQuantity },
        reservedQuantity: { $gte: allocation.allocatedQuantity },
      },
      {
        $inc: {
          quantity: -allocation.allocatedQuantity,
          reservedQuantity: -allocation.allocatedQuantity,
        },
        $set: { storageStatus: nextStorageStatus },
      },
      { new: true, runValidators: true, session },
    );
    if (!updatedItem) throw new HttpError(409, "Reserved inventory changed. Refresh the request before issuing.");

    const updatedAllocation = await RequestAllocation.updateOne(
      { _id: allocation._id, allocationStatus: "Reserved" },
      { $set: { allocationStatus: "Issued" } },
      { session },
    );
    if (updatedAllocation.modifiedCount !== 1) {
      throw new HttpError(409, "Inventory allocation changed. Refresh the request before issuing.");
    }
  }
}

async function transitionAllocatedRequestStatus({
  bloodRequest,
  bank,
  expectedStatus,
  nextStatus,
  adminRemarks,
  userId,
  confirmIssue,
}) {
  const session = await mongoose.startSession();
  let updatedRequest;
  let updatedRecipient;

  try {
    await session.withTransaction(async () => {
      const currentRequest = await BloodRequest.findById(bloodRequest._id).session(session);
      if (!currentRequest) {
        throw new HttpError(404, "Blood request not found.");
      }
      const recipient = recipientForBank(currentRequest, bank._id);
      const isLegacyRequest = !recipient && currentRequest.bloodBankId?.toString() === bank._id.toString();
      const currentStatus = recipient?.status ?? currentRequest.status;
      if (currentStatus !== expectedStatus) {
        throw new HttpError(409, "Request status changed during review. Reload the request and retry.");
      }
      if (!recipient && !isLegacyRequest) {
        throw new HttpError(409, "This request must be handled through its assigned recipient record.");
      }

      const quantityApproved = recipient?.quantityApproved ?? currentRequest.quantityApproved;
      if (nextStatus === "Reserved") {
        if (!["Approved", "Partially Approved", "Ready for Collection"].includes(currentStatus)) {
          throw new HttpError(409, "Approve the request before reserving inventory.");
        }
        if (quantityApproved <= 0) throw new HttpError(409, "Approve a product quantity before reserving inventory.");
        const existingAllocation = await RequestAllocation.findOne({
          requestId: currentRequest._id,
          bloodBankId: bank._id,
          allocationStatus: "Reserved",
        }).session(session);
        if (existingAllocation) throw new HttpError(409, "Inventory is already reserved for this request.");
        await reserveRequestInventory({
          bloodRequest: currentRequest,
          bank,
          quantity: quantityApproved,
          userId,
          session,
        });
      } else {
        if (currentStatus !== "Reserved") throw new HttpError(409, "Reserve inventory before confirming issue.");
        if (confirmIssue !== true) throw new HttpError(400, "Confirm product issue before completing the request.");
        await issueReservedInventory({ requestId: currentRequest._id, bank, userId, session });
      }

      await RequestStatusHistory.create([{
        requestId: currentRequest._id,
        bloodBankId: bank._id,
        status: nextStatus,
        updatedByUserId: userId,
        remarks: adminRemarks,
      }], { session });

      const updateFilter = { _id: currentRequest._id };
      let update;
      if (isLegacyRequest) {
        updateFilter.bloodBankId = bank._id;
        updateFilter.status = currentStatus;
        update = { $set: { status: nextStatus, quantityApproved, adminRemarks } };
      } else {
        const recipientsForAggregate = currentRequest.recipients.map((item) => (
          item.bloodBankId.toString() === bank._id.toString()
            ? { ...item.toObject(), status: nextStatus, quantityApproved, adminRemarks }
            : item
        ));
        const totalApproved = recipientsForAggregate.reduce((total, item) => total + item.quantityApproved, 0);
        updateFilter.recipients = { $elemMatch: { bloodBankId: bank._id, status: currentStatus } };
        update = {
          $set: {
            "recipients.$.status": nextStatus,
            "recipients.$.quantityApproved": quantityApproved,
            "recipients.$.adminRemarks": adminRemarks,
            adminRemarks,
            status: aggregateRequestStatus(recipientsForAggregate, currentRequest.quantityRequested),
            quantityApproved: Math.min(totalApproved, currentRequest.quantityRequested),
          },
        };
      }
      updatedRequest = await BloodRequest.findOneAndUpdate(
        updateFilter,
        update,
        { new: true, runValidators: true, session },
      );
      if (!updatedRequest) throw new HttpError(409, "Request status changed during review. Reload the request and retry.");

      const recipientStatus = recipientStatusForRequestStatus(nextStatus);
      const recipientAudit = {
        city: currentRequest.city,
        offeredQuantity: quantityApproved,
        unitOfMeasure: currentRequest.unitOfMeasure,
        adminRemarks,
        respondedBy: userId,
        respondedAt: new Date(),
      };
      if (recipientStatus) recipientAudit.recipientStatus = recipientStatus;
      updatedRecipient = await RequestRecipient.findOneAndUpdate(
        { requestId: currentRequest._id, bloodBankId: bank._id },
        { $set: recipientAudit },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session },
      );
    });
  } finally {
    await session.endSession();
  }

  return requestForBank(updatedRequest, bank._id, updatedRecipient);
}

export const updateRequestStatus = asyncHandler(async (req, res) => {
  const bank = await getEligibleBloodBank(req.user._id);
  const bloodRequest = await BloodRequest.findOne(requestIdentifierFilter(req.params.id));
  if (!bloodRequest) throw new HttpError(404, "Blood request not found.");
  if (!await RequestRecipient.exists({ requestId: bloodRequest._id, bloodBankId: bank._id })) {
    throw new HttpError(404, "Blood request not found.");
  }

  const recipient = recipientForBank(bloodRequest, bank._id);
  const isLegacyRequest = !recipient && bloodRequest.bloodBankId?.toString() === bank._id.toString();
  if (!recipient && !isLegacyRequest) throw new HttpError(409, "This request must be handled through its assigned recipient record.");
  const nextStatus = req.body.status;
  if (!REQUEST_STATUSES.includes(nextStatus)) throw new HttpError(400, "Request status is invalid.");
  const adminRemarks = typeof req.body.adminRemarks === "string" ? req.body.adminRemarks.trim() : "";
  if (adminRemarks.length > 1000) throw new HttpError(400, "Admin remarks must be 1000 characters or fewer.");
  const previousStatus = recipient?.status ?? bloodRequest.status;
  let quantityApproved = recipient?.quantityApproved ?? bloodRequest.quantityApproved;

  if (nextStatus === "Reserved" || nextStatus === "Completed") {
    const request = await transitionAllocatedRequestStatus({
      bloodRequest,
      bank,
      expectedStatus: previousStatus,
      nextStatus,
      adminRemarks,
      userId: req.user._id,
      confirmIssue: req.body.confirmIssue,
    });
    return res.json({ request });
  }

  if (previousStatus === "Pending" && nextStatus === "Under Review") {
    quantityApproved = 0;
  } else if (["Pending", "Under Review"].includes(previousStatus) && nextStatus === "Approved") {
    quantityApproved = req.body.quantityApproved === undefined
      ? bloodRequest.quantityRequested
      : parsePositiveInteger(req.body.quantityApproved, "Quantity approved");
    if (quantityApproved !== bloodRequest.quantityRequested) {
      throw new HttpError(400, "Use Partially Approved when approving fewer than requested.");
    }
    if (await availableQuantity(bank._id, bloodRequest.productType, bloodRequest.bloodGroup, bloodRequest.unitOfMeasure) < quantityApproved) {
      throw new HttpError(409, "There are not enough available product units to approve this request.");
    }
  } else if (["Pending", "Under Review"].includes(previousStatus) && nextStatus === "Partially Approved") {
    quantityApproved = parsePositiveInteger(req.body.quantityApproved, "Quantity approved");
    if (quantityApproved >= bloodRequest.quantityRequested) {
      throw new HttpError(400, "Partial approval must be fewer units than requested.");
    }
    if (await availableQuantity(bank._id, bloodRequest.productType, bloodRequest.bloodGroup, bloodRequest.unitOfMeasure) < quantityApproved) {
      throw new HttpError(409, "There are not enough available product units for this partial approval.");
    }
  } else if (["Pending", "Under Review"].includes(previousStatus) && ["Rejected", "Cancelled"].includes(nextStatus)) {
    quantityApproved = 0;
  } else if (["Approved", "Partially Approved"].includes(previousStatus) && nextStatus === "Ready for Collection") {
    if (quantityApproved <= 0) throw new HttpError(409, "Approve product quantity before marking the request ready.");
    if (await availableQuantity(bank._id, bloodRequest.productType, bloodRequest.bloodGroup, bloodRequest.unitOfMeasure) < quantityApproved) {
      throw new HttpError(409, "Available product stock has changed. Review stock before marking the request ready.");
    }
  } else {
    throw new HttpError(409, "This request status transition is not allowed.");
  }

  const historyEntry = await RequestStatusHistory.create({
    requestId: bloodRequest._id,
    bloodBankId: bank._id,
    status: nextStatus,
    updatedByUserId: req.user._id,
    remarks: adminRemarks,
  });
  let updatedRequest;
  let updatedRecipient;
  try {
    const updateFilter = { _id: bloodRequest._id };
    let update;
    if (isLegacyRequest) {
      updateFilter.bloodBankId = bank._id;
      updateFilter.status = previousStatus;
      update = { $set: { status: nextStatus, quantityApproved, adminRemarks } };
    } else {
      const recipientsForAggregate = bloodRequest.recipients.map((item) => (
        item.bloodBankId.toString() === bank._id.toString()
          ? { ...item.toObject(), status: nextStatus, quantityApproved }
          : item
      ));
      const totalApproved = recipientsForAggregate.reduce((total, item) => total + item.quantityApproved, 0);
      updateFilter.recipients = { $elemMatch: { bloodBankId: bank._id, status: previousStatus } };
      update = {
        $set: {
          "recipients.$.status": nextStatus,
          "recipients.$.quantityApproved": quantityApproved,
          "recipients.$.adminRemarks": adminRemarks,
          adminRemarks,
          status: aggregateRequestStatus(recipientsForAggregate, bloodRequest.quantityRequested),
          quantityApproved: Math.min(totalApproved, bloodRequest.quantityRequested),
        },
      };
    }
    updatedRequest = await BloodRequest.findOneAndUpdate(updateFilter, update, { new: true, runValidators: true });
    if (!updatedRequest) throw new HttpError(409, "Request status changed during review. Reload the request and retry.");
    if (bloodRequest.city) {
      const nextRecipientStatus = recipientStatusForRequestStatus(nextStatus);
      const recipientAudit = {
        city: bloodRequest.city,
        recipientStatus: nextRecipientStatus,
        offeredQuantity: quantityApproved,
        unitOfMeasure: bloodRequest.unitOfMeasure,
        adminRemarks,
        respondedBy: req.user._id,
        respondedAt: new Date(),
      };
      if (nextRecipientStatus === "Offer Selected") {
        recipientAudit.offerSelectedBy = req.user._id;
        recipientAudit.offerSelectedAt = new Date();
      }
      if (nextRecipientStatus === "Closed") {
        recipientAudit.closedBy = req.user._id;
        recipientAudit.closedAt = new Date();
      }
      updatedRecipient = await RequestRecipient.findOneAndUpdate(
        { requestId: bloodRequest._id, bloodBankId: bank._id },
        { $set: recipientAudit },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
      );
    }
  } catch (error) {
    await RequestStatusHistory.deleteOne({ _id: historyEntry._id });
    throw error;
  }
  res.json({
    request: requestForBank(updatedRequest, bank._id, updatedRecipient),
  });
});
