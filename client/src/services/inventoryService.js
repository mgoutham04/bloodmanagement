import { apiRequest } from "./apiClient.js";

function dateOnly(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function normalizeInventoryItem(item) {
  return {
    ...item,
    group: item.bloodGroup,
    unitId: item.unitCode,
    reservedQuantity: item.reservedQuantity ?? 0,
    collectionDate: dateOnly(item.collectionDate),
    processingDate: dateOnly(item.processingDate),
    expiryDate: dateOnly(item.expiryDate),
  };
}

export async function getInventory(signal) {
  const { inventory } = await apiRequest("/inventory", { signal });
  return inventory.map(normalizeInventoryItem);
}

export async function getExpiryReview(signal) {
  const result = await apiRequest("/inventory/expiry-review", { signal });
  return {
    inventory: result.inventory.map(normalizeInventoryItem),
    fefoRecommendations: result.fefoRecommendations.map(normalizeInventoryItem),
  };
}

export async function createInventoryItem(item) {
  const { inventory } = await apiRequest("/inventory", {
    method: "POST",
    body: { ...item, bloodGroup: item.group },
  });
  return normalizeInventoryItem(inventory);
}

export async function updateInventoryItem(id, item) {
  const { inventory } = await apiRequest(`/inventory/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: { ...item, bloodGroup: item.group },
  });
  return normalizeInventoryItem(inventory);
}

export async function deleteInventoryItem(id) {
  return apiRequest(`/inventory/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getProductStockSettings(signal) {
  const { settings } = await apiRequest("/product-stock-settings", { signal });
  return settings.map((setting) => ({
    ...setting,
    id: setting._id,
    group: setting.bloodGroup,
  }));
}

export async function saveProductStockSetting(setting) {
  const { setting: savedSetting } = await apiRequest("/product-stock-settings", {
    method: "PUT",
    body: {
      productType: setting.productType,
      bloodGroup: setting.group,
      unitOfMeasure: setting.unitOfMeasure,
      minimumQuantity: Number(setting.minimumQuantity),
      warningQuantity: Number(setting.warningQuantity),
    },
  });
  return {
    ...savedSetting,
    id: savedSetting._id,
    group: savedSetting.bloodGroup,
  };
}

export async function deleteProductStockSetting(id) {
  return apiRequest(`/product-stock-settings/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getLowStockAlerts(signal) {
  return apiRequest("/inventory/low-stock", { signal });
}
