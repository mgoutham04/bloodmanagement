// Enforces blood-bank ownership for inventory reads, changes, and stock alerts.
import BloodBank from "../models/BloodBank.js";
import BloodInventory, {
  BLOOD_GROUPS,
  BLOOD_PRODUCT_TYPES,
  STORAGE_STATUSES,
  TEST_STATUSES,
  UNIT_OF_MEASURES,
} from "../models/BloodInventory.js";
import { asyncHandler, HttpError, parseDate, parsePositiveInteger, validateBloodGroup } from "../utils/http.js";
import { getFefoRecommendations } from "../utils/fefoHelper.js";

async function getOwnedBloodBank(userId) {
  const bloodBank = await BloodBank.findOne({ adminUserId: userId });
  if (!bloodBank) throw new HttpError(403, "This admin account is not associated with a blood bank.");
  return bloodBank;
}

function parseInventoryDates(body) {
  const collectionDate = parseDate(body.collectionDate, "Collection date");
  const expiryDate = parseDate(body.expiryDate, "Expiry date");
  return { collectionDate, expiryDate };
}

function validateStorageStatus(status) {
  if (!STORAGE_STATUSES.includes(status)) throw new HttpError(400, `Storage status must be one of: ${STORAGE_STATUSES.join(", ")}.`);
  return status;
}

function validateTestStatus(status) {
  if (!TEST_STATUSES.includes(status)) throw new HttpError(400, `Test status must be one of: ${TEST_STATUSES.join(", ")}.`);
  return status;
}

function validateUnitOfMeasure(unitOfMeasure) {
  if (!UNIT_OF_MEASURES.includes(unitOfMeasure)) throw new HttpError(400, `Unit of measure must be one of: ${UNIT_OF_MEASURES.join(", ")}.`);
  return unitOfMeasure;
}

function parseOptionalDate(value, field) {
  if (value === undefined || value === null || value === "") return undefined;
  return parseDate(value, field);
}

function parseNotes(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateExpiryVerification(value) {
  if (typeof value !== "boolean") throw new HttpError(400, "Expiry verification must be true or false.");
  return value;
}

function validateProductType(value) {
  if (!BLOOD_PRODUCT_TYPES.includes(value)) throw new HttpError(400, "Blood product type is invalid.");
  return value;
}

export const getInventory = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const filter = { bloodBankId: bloodBank._id };
  if (req.query.productType) filter.productType = validateProductType(req.query.productType);
  if (req.query.bloodGroup) filter.bloodGroup = validateBloodGroup(req.query.bloodGroup, BLOOD_GROUPS);
  if (req.query.storageStatus) filter.storageStatus = validateStorageStatus(req.query.storageStatus);
  const inventory = await BloodInventory.find(filter).sort({ expiryDate: 1, unitCode: 1 });
  res.json({ inventory });
});

export const getInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const item = await BloodInventory.findOne({ _id: req.params.id, bloodBankId: bloodBank._id });
  if (!item) throw new HttpError(404, "Inventory item not found.");
  res.json({ inventory: item });
});

export const createInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const { collectionDate, expiryDate } = parseInventoryDates(req.body);
  const quantity = parsePositiveInteger(req.body.quantity, "Quantity");
  const productType = validateProductType(req.body.productType);
  const unitOfMeasure = req.body.unitOfMeasure === undefined ? "Unit" : validateUnitOfMeasure(req.body.unitOfMeasure);
  const processingDate = parseOptionalDate(req.body.processingDate, "Processing date");
  const storageLocation = typeof req.body.storageLocation === "string" ? req.body.storageLocation.trim() : "";
  const unitCode = typeof req.body.unitCode === "string" ? req.body.unitCode.trim().toUpperCase() : "";
  if (!unitCode || unitCode.length > 60) throw new HttpError(400, "Unit code is required and must be no more than 60 characters.");
  if (!storageLocation || storageLocation.length > 160) throw new HttpError(400, "Storage location is required and must be no more than 160 characters.");
  const storageStatus = req.body.storageStatus ? validateStorageStatus(req.body.storageStatus) : "Available";
  if (storageStatus === "Reserved") {
    throw new HttpError(400, "Reserve inventory through an approved blood request.");
  }
  const testStatus = req.body.testStatus ? validateTestStatus(req.body.testStatus) : "Pending Verification";
  const expiryVerified = req.body.expiryVerified === undefined ? false : validateExpiryVerification(req.body.expiryVerified);
  const notes = parseNotes(req.body.notes);
  const bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);

  const item = await BloodInventory.create({
    bloodBankId: bloodBank._id,
    unitCode,
    productType,
    bloodGroup,
    quantity,
    unitOfMeasure,
    collectionDate,
    ...(processingDate ? { processingDate } : {}),
    expiryDate,
    expiryVerified,
    storageLocation,
    storageStatus,
    testStatus,
    notes,
  });
  res.status(201).json({ inventory: item });
});

export const updateInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const item = await BloodInventory.findOne({ _id: req.params.id, bloodBankId: bloodBank._id });
  if (!item) throw new HttpError(404, "Inventory item not found.");

  const fields = ["unitCode", "productType", "bloodGroup", "quantity", "unitOfMeasure", "collectionDate", "processingDate", "expiryDate", "expiryVerified", "storageLocation", "storageStatus", "testStatus", "notes"];
  const hasChanges = fields.some((field) => Object.hasOwn(req.body, field));
  if (!hasChanges) throw new HttpError(400, "Provide at least one inventory field to update.");
  const reservedFields = fields.filter((field) => field !== "notes");
  if ((item.reservedQuantity ?? 0) > 0 && reservedFields.some((field) => Object.hasOwn(req.body, field))) {
    throw new HttpError(409, "Inventory with reserved quantity cannot be changed until it is issued.");
  }

  if (Object.hasOwn(req.body, "unitCode")) {
    item.unitCode = typeof req.body.unitCode === "string" ? req.body.unitCode.trim().toUpperCase() : "";
    if (!item.unitCode || item.unitCode.length > 60) throw new HttpError(400, "Unit code is required and must be no more than 60 characters.");
  }
  if (Object.hasOwn(req.body, "productType")) item.productType = validateProductType(req.body.productType);
  if (Object.hasOwn(req.body, "bloodGroup")) item.bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);
  if (Object.hasOwn(req.body, "quantity")) item.quantity = parsePositiveInteger(req.body.quantity, "Quantity", true);
  if (Object.hasOwn(req.body, "collectionDate")) item.collectionDate = parseDate(req.body.collectionDate, "Collection date");
  if (Object.hasOwn(req.body, "unitOfMeasure")) item.unitOfMeasure = validateUnitOfMeasure(req.body.unitOfMeasure);
  if (Object.hasOwn(req.body, "processingDate")) {
    const processingDate = parseOptionalDate(req.body.processingDate, "Processing date");
    if (processingDate) item.processingDate = processingDate;
    else item.processingDate = undefined;
  }
  if (Object.hasOwn(req.body, "expiryDate")) item.expiryDate = parseDate(req.body.expiryDate, "Expiry date");
  if (Object.hasOwn(req.body, "expiryVerified")) {
    item.expiryVerified = validateExpiryVerification(req.body.expiryVerified);
  }
  if (Object.hasOwn(req.body, "storageLocation")) {
    item.storageLocation = typeof req.body.storageLocation === "string" ? req.body.storageLocation.trim() : "";
    if (!item.storageLocation || item.storageLocation.length > 160) throw new HttpError(400, "Storage location is required and must be no more than 160 characters.");
  }
  if (Object.hasOwn(req.body, "storageStatus")) {
    const storageStatus = validateStorageStatus(req.body.storageStatus);
    if (storageStatus === "Reserved" && (item.reservedQuantity ?? 0) === 0) {
      throw new HttpError(400, "Reserve inventory through an approved blood request.");
    }
    item.storageStatus = storageStatus;
  }
  if (Object.hasOwn(req.body, "testStatus")) item.testStatus = validateTestStatus(req.body.testStatus);
  if (Object.hasOwn(req.body, "notes")) item.notes = parseNotes(req.body.notes);
  await item.save();
  res.json({ inventory: item });
});

export const deleteInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const item = await BloodInventory.findOne({ _id: req.params.id, bloodBankId: bloodBank._id });
  if (!item) throw new HttpError(404, "Inventory item not found.");
  if ((item.reservedQuantity ?? 0) > 0) {
    throw new HttpError(409, "Inventory with reserved quantity cannot be deleted until it is issued.");
  }
  await item.deleteOne();
  res.json({ message: "Inventory item deleted." });
});

export const getExpiryReview = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const inventory = await BloodInventory.find({ bloodBankId: bloodBank._id })
    .sort({ productType: 1, bloodGroup: 1, expiryDate: 1, unitCode: 1 });
  res.json({
    inventory,
    fefoRecommendations: getFefoRecommendations(inventory),
  });
});
