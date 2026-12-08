// Restricts product stock settings to admins of the owning blood bank.
import { Router } from "express";
import {
  deleteProductStockSettings,
  getProductStockSettings,
  saveProductStockSettings,
} from "../controllers/productStockSettingsController.js";
import { authenticateToken, requireRoles } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";
import { requireObjectBody } from "../utils/http.js";

const router = Router();
router.use(requireDatabase, authenticateToken, requireRoles("admin"));
router.get("/", getProductStockSettings);
router.put("/", requireObjectBody, saveProductStockSettings);
router.delete("/:id", deleteProductStockSettings);

export default router;
