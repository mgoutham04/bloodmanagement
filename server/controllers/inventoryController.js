// Enforces blood-bank ownership for inventory reads, changes, and stock alerts.
import BloodBank from "../models/BloodBank.js";
import BloodInventory, { BLOOD_GROUPS } from "../models/BloodInventory.js";
import { asyncHandler, HttpError, parseDate, parsePositiveInteger, validateBloodGroup } from "../utils/http.js";

async function getOwnedBloodBank(userId) {
  const bloodBank = await BloodBank.findOne({ adminUserId: userId });
  if (!bloodBank) throw new HttpError(403, "This admin account is not associated with a blood bank.");
  return bloodBank;
}

function parseInventoryDates(body) {
  const collectionDate = parseDate(body.collectionDate, "Collection date");
  const expiryDate = parseDate(body.expiryDate, "Expiry date");
  if (expiryDate <= collectionDate) throw new HttpError(400, "Expiry date must be after collection date.");
  return { collectionDate, expiryDate };
}

function validateInventoryStatus(status, allowCurrent = false) {
  const allowed = allowCurrent ? ["Available", "Reserved", "Expired"] : ["Available", "Reserved"];
  if (!allowed.includes(status)) throw new HttpError(400, `Status must be one of: ${allowed.join(", ")}.`);
  return status;
}

export const getInventory = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const filter = { bloodBankId: bloodBank._id };
  if (req.query.bloodGroup) filter.bloodGroup = validateBloodGroup(req.query.bloodGroup, BLOOD_GROUPS);
  if (req.query.status) filter.status = validateInventoryStatus(req.query.status, true);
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
  const storageLocation = typeof req.body.storageLocation === "string" ? req.body.storageLocation.trim() : "";
  const unitCode = typeof req.body.unitCode === "string" ? req.body.unitCode.trim().toUpperCase() : "";
  if (!unitCode || unitCode.length > 60) throw new HttpError(400, "Unit code is required and must be no more than 60 characters.");
  if (!storageLocation || storageLocation.length > 160) throw new HttpError(400, "Storage location is required and must be no more than 160 characters.");
  const status = req.body.status ? validateInventoryStatus(req.body.status) : "Available";
  const bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);

  const item = await BloodInventory.create({
    bloodBankId: bloodBank._id,
    unitCode,
    bloodGroup,
    quantity,
    collectionDate,
    expiryDate,
    storageLocation,
    status,
  });
  res.status(201).json({ inventory: item });
});

export const updateInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const item = await BloodInventory.findOne({ _id: req.params.id, bloodBankId: bloodBank._id });
  if (!item) throw new HttpError(404, "Inventory item not found.");

  const fields = ["unitCode", "bloodGroup", "quantity", "collectionDate", "expiryDate", "storageLocation", "status"];
  const hasChanges = fields.some((field) => Object.hasOwn(req.body, field));
  if (!hasChanges) throw new HttpError(400, "Provide at least one inventory field to update.");

  if (Object.hasOwn(req.body, "unitCode")) {
    item.unitCode = typeof req.body.unitCode === "string" ? req.body.unitCode.trim().toUpperCase() : "";
    if (!item.unitCode || item.unitCode.length > 60) throw new HttpError(400, "Unit code is required and must be no more than 60 characters.");
  }
  if (Object.hasOwn(req.body, "bloodGroup")) item.bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);
  if (Object.hasOwn(req.body, "quantity")) item.quantity = parsePositiveInteger(req.body.quantity, "Quantity", true);
  if (Object.hasOwn(req.body, "collectionDate")) item.collectionDate = parseDate(req.body.collectionDate, "Collection date");
  if (Object.hasOwn(req.body, "expiryDate")) item.expiryDate = parseDate(req.body.expiryDate, "Expiry date");
  if (item.expiryDate <= item.collectionDate) throw new HttpError(400, "Expiry date must be after collection date.");
  if (Object.hasOwn(req.body, "storageLocation")) {
    item.storageLocation = typeof req.body.storageLocation === "string" ? req.body.storageLocation.trim() : "";
    if (!item.storageLocation || item.storageLocation.length > 160) throw new HttpError(400, "Storage location is required and must be no more than 160 characters.");
  }
  if (Object.hasOwn(req.body, "status")) item.status = validateInventoryStatus(req.body.status, true);
  if (item.quantity === 0 && item.status !== "Issued") {
    throw new HttpError(400, "Inventory with zero quantity cannot be marked Available or Reserved.");
  }

  await item.save();
  res.json({ inventory: item });
});

export const deleteInventoryItem = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const item = await BloodInventory.findOneAndDelete({ _id: req.params.id, bloodBankId: bloodBank._id });
  if (!item) throw new HttpError(404, "Inventory item not found.");
  res.json({ message: "Inventory item deleted." });
});

export const getLowStockAlerts = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const stockTotals = await BloodInventory.aggregate([
    { $match: { bloodBankId: bloodBank._id, status: "Available", expiryDate: { $gte: today }, quantity: { $gt: 0 } } },
    { $group: { _id: "$bloodGroup", availableUnits: { $sum: "$quantity" } } },
  ]);
  const totalsByGroup = new Map(stockTotals.map((row) => [row._id, row.availableUnits]));
  const rules = bloodBank.minimumStockByGroup;
  const alerts = BLOOD_GROUPS.map((bloodGroup) => {
    const availableUnits = totalsByGroup.get(bloodGroup) ?? 0;
    const minimumUnits = rules.get(bloodGroup) ?? 0;
    return { bloodGroup, availableUnits, minimumUnits, deficit: Math.max(0, minimumUnits - availableUnits) };
  }).filter((row) => row.availableUnits < row.minimumUnits);
  res.json({ alerts });
});

export const getExpiringAlerts = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const days = req.query.days === undefined ? 7 : parsePositiveInteger(req.query.days, "Days", true);
  if (days > 90) throw new HttpError(400, "Days must be 90 or fewer.");
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  const inventory = await BloodInventory.find({
    bloodBankId: bloodBank._id,
    status: "Available",
    quantity: { $gt: 0 },
    expiryDate: { $gte: start, $lte: end },
  }).sort({ expiryDate: 1 });
  res.json({ inventory });
});
