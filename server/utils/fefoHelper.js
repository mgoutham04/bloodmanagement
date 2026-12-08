// Builds advisory FEFO orderings within each verified product/group combination.
function dateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().slice(0, 10);
}

function compareInventory(a, b) {
  return a.productType.localeCompare(b.productType)
    || a.bloodGroup.localeCompare(b.bloodGroup)
    || dateKey(a.expiryDate).localeCompare(dateKey(b.expiryDate))
    || a.unitCode.localeCompare(b.unitCode);
}

export function getFefoRecommendations(inventory, today = new Date()) {
  const todayKey = dateKey(today);
  const eligibleInventory = inventory
    .filter((item) => ["Available", "Reserved"].includes(item.storageStatus)
      && item.testStatus === "Verified"
      && item.expiryVerified === true
      && item.quantity > (item.reservedQuantity ?? 0)
      && !(item.storageStatus === "Reserved" && !(item.reservedQuantity > 0))
      && dateKey(item.expiryDate) >= todayKey)
    .sort(compareInventory);
  const groupPositions = new Map();

  return eligibleInventory.map((item) => {
    const key = `${item.productType}|${item.bloodGroup}`;
    const recommendationOrder = (groupPositions.get(key) ?? 0) + 1;
    groupPositions.set(key, recommendationOrder);
    const record = typeof item.toObject === "function" ? item.toObject() : { ...item };
    return {
      ...record,
      availableQuantity: Math.max(0, item.quantity - (item.reservedQuantity ?? 0)),
      recommendationOrder,
      recommendedAction: recommendationOrder === 1
        ? "Review first within this product/group"
        : `Next in this product/group order (${recommendationOrder})`,
    };
  });
}
