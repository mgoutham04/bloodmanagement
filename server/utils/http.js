// Provides small shared Express helpers for errors, async routes, and validation.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function requireObjectBody(req, _res, next) {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return next(new HttpError(400, "Request body must be a JSON object."));
  }
  return next();
}

export function requireText(value, field, maxLength = 200) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} is required and must be no more than ${maxLength} characters.`);
  }
  return value.trim();
}

export function parseDate(value, field) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new HttpError(400, `${field} must be a valid date.`);
  return date;
}

export function parsePositiveInteger(value, field, allowZero = false) {
  const number = Number(value);
  if (!Number.isInteger(number) || (allowZero ? number < 0 : number <= 0)) {
    throw new HttpError(400, `${field} must be a ${allowZero ? "non-negative" : "positive"} whole number.`);
  }
  return number;
}

export function validateBloodGroup(value, groups) {
  const normalized = typeof value === "string" ? value.replaceAll("−", "-") : value;
  if (!groups.includes(normalized)) throw new HttpError(400, "Blood group is invalid.");
  return normalized;
}
