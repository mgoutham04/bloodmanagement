// Restricts inventory CRUD and stock alerts to admins of the owning blood bank.
import { Router } from "express";
import {
  createInventoryItem,
  deleteInventoryItem,
  getExpiringAlerts,
  getInventory,
  getInventoryItem,
  getLowStockAlerts,
  updateInventoryItem,
} from "../controllers/inventoryController.js";
import { authenticateToken, requireRoles } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";
import { requireObjectBody } from "../utils/http.js";

const router = Router();
router.use(requireDatabase, authenticateToken, requireRoles("admin"));
router.get("/low-stock", getLowStockAlerts);
router.get("/expiring", getExpiringAlerts);
router.get("/", getInventory);
router.post("/", requireObjectBody, createInventoryItem);
router.get("/:id", getInventoryItem);
router.patch("/:id", requireObjectBody, updateInventoryItem);
router.delete("/:id", deleteInventoryItem);

export default router;
