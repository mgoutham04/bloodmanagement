// Converts known application and database validation errors to safe API responses.
export function errorMiddleware(err, _req, res, next) {
  if (res.headersSent) return next(err);

  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((error) => error.message).join(" ");
    return res.status(400).json({ message: message || "Request validation failed." });
  }
  if (err.name === "CastError") return res.status(400).json({ message: "A request field has an invalid value." });
  if (err.code === 11000) return res.status(409).json({ message: "A record with the same unique value already exists." });
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Request body must contain valid JSON." });

  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error("API request failed:", err);
  return res.status(status).json({
    message: status >= 500 ? "Internal server error." : err.message,
  });
}
