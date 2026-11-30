// Placeholder utility for ordering inventory by first-expiring-first-out.
export function sortByExpiry(items) {
  return [...items].sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
}
