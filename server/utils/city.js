export function normalizeCity(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : value;
}

export function normalizedCityExpression(field) {
  return {
    $toLower: {
      $trim: { input: { $ifNull: [field, ""] } },
    },
  };
}
