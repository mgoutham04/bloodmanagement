// Creates the Express API server and exposes its health-check endpoint.
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import { connectDB, logMongoConnectionDiagnostics } from "./config/db.js";
import { errorMiddleware } from "./middleware/errorMiddleware.js";
import { HttpError } from "./utils/http.js";
import authRoutes from "./routes/authRoutes.js";
import inventoryRoutes from "./routes/inventoryRoutes.js";
import productStockSettingsRoutes from "./routes/productStockSettingsRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import requestRoutes from "./routes/requestRoutes.js";
import bloodBankRoutes from "./routes/bloodBankRoutes.js";
import { configureSocketServer } from "./socket.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), ".env") });

export const app = express();
const PORT = process.env.PORT || 5000;
const developmentOrigins = process.env.NODE_ENV === "production"
  ? ""
  : "http://localhost:5173,http://127.0.0.1:5173";
const allowedOrigins = (process.env.CORS_ORIGINS || developmentOrigins)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const httpServer = createServer(app);
configureSocketServer(httpServer, allowedOrigins);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new HttpError(403, "Origin is not allowed by CORS."));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    databaseConnected: mongoose.connection.readyState === 1,
  });
});
app.use("/api/auth", authRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/product-stock-settings", productStockSettingsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/blood-banks", bloodBankRoutes);
app.use((_req, res) => {
  res.status(404).json({ message: "API endpoint not found." });
});
app.use(errorMiddleware);

export async function startServer() {
  try {
    logMongoConnectionDiagnostics();
    await connectDB();

    httpServer.listen(PORT, () => {
      console.log(`API server listening on port ${PORT}.`);
    });
  } catch (error) {
    console.error("Failed to start API server:", error);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer();
}
