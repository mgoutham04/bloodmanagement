// Manages each admin's editable product-and-group stock thresholds.
import BloodBank from "../models/BloodBank.js";
import BloodInventory, { BLOOD_GROUPS, BLOOD_PRODUCT_TYPES, UNIT_OF_MEASURES } from "../models/BloodInventory.js";
import ProductStockSettings from "../models/ProductStockSettings.js";
import { asyncHandler, HttpError, validateBloodGroup } from "../utils/http.js";

async function getOwnedBloodBank(userId) {
  const bloodBank = await BloodBank.findOne({ adminUserId: userId });
  if (!bloodBank) throw new HttpError(403, "This admin account is not associated with a blood bank.");
  return bloodBank;
}

function parseQuantity(value, field) {
  if (value === "" || value === null || value === undefined) {
    throw new HttpError(400, `${field} is required and must be a non-negative number.`);
  }
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new HttpError(400, `${field} must be a non-negative number.`);
  }
  return quantity;
}

export const getProductStockSettings = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const settings = await ProductStockSettings.find({ bloodBankId: bloodBank._id })
    .sort({ productType: 1, bloodGroup: 1 });
  res.json({ settings });
});

export const saveProductStockSettings = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const { productType, unitOfMeasure } = req.body;
  if (!BLOOD_PRODUCT_TYPES.includes(productType)) throw new HttpError(400, "Blood product type is invalid.");
  if (!UNIT_OF_MEASURES.includes(unitOfMeasure)) throw new HttpError(400, "Unit of measure is invalid.");

  const bloodGroup = validateBloodGroup(req.body.bloodGroup, BLOOD_GROUPS);
  const minimumQuantity = parseQuantity(req.body.minimumQuantity, "Minimum quantity");
  const warningQuantity = parseQuantity(req.body.warningQuantity, "Warning quantity");
  if (warningQuantity < minimumQuantity) {
    throw new HttpError(400, "Warning quantity must be greater than or equal to minimum quantity.");
  }

  const setting = await ProductStockSettings.findOneAndUpdate(
    { bloodBankId: bloodBank._id, productType, bloodGroup },
    {
      $set: {
        minimumQuantity,
        warningQuantity,
        unitOfMeasure,
        updatedBy: req.user._id,
        updatedAt: new Date(),
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json({ setting });
});

export const deleteProductStockSettings = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const setting = await ProductStockSettings.findOneAndDelete({
    _id: req.params.id,
    bloodBankId: bloodBank._id,
  });
  if (!setting) throw new HttpError(404, "Product stock setting not found.");
  res.json({ message: "Product stock setting deleted." });
});

export const getLowStockAlerts = asyncHandler(async (req, res) => {
  const bloodBank = await getOwnedBloodBank(req.user._id);
  const [settings, stockTotals] = await Promise.all([
    ProductStockSettings.find({ bloodBankId: bloodBank._id }),
    BloodInventory.aggregate([
      {
        $match: {
          bloodBankId: bloodBank._id,
          quantity: { $gt: 0 },
          $or: [
            { storageStatus: "Available" },
            { storageStatus: "Reserved", reservedQuantity: { $gt: 0 } },
          ],
        },
      },
      {
        $group: {
          _id: { productType: "$productType", bloodGroup: "$bloodGroup", unitOfMeasure: "$unitOfMeasure" },
          availableQuantity: {
            $sum: {
              $cond: [
                { $gt: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
                { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  const quantityByCombination = new Map(stockTotals.map(({ _id, availableQuantity }) => [
    `${_id.productType}|${_id.bloodGroup}|${_id.unitOfMeasure}`,
    availableQuantity,
  ]));
  const alerts = settings.flatMap((setting) => {
    const key = `${setting.productType}|${setting.bloodGroup}|${setting.unitOfMeasure}`;
    const availableQuantity = quantityByCombination.get(key) ?? 0;
    const alertLevel = availableQuantity < setting.minimumQuantity
      ? "Minimum"
      : availableQuantity < setting.warningQuantity ? "Warning" : null;
    return alertLevel ? [{ ...setting.toObject(), availableQuantity, alertLevel }] : [];
  });
  res.json({ alerts });
});
