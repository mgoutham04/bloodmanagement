export function getAvailableInventoryQuantity(item) {
  if (item.storageStatus === "Reserved" && !(item.reservedQuantity > 0)) return 0;
  if (!["Available", "Reserved"].includes(item.storageStatus)) return 0;
  return Math.max(0, item.quantity - (item.reservedQuantity ?? 0));
}
