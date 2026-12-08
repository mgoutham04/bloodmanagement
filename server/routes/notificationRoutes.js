// Restricts notifications to the authenticated requester or blood-bank admin.
import { Router } from "express";
import { getNotifications, markNotificationRead } from "../controllers/notificationController.js";
import { authenticateToken, requireRoles } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";

const router = Router();
router.use(requireDatabase, authenticateToken, requireRoles("admin", "requester"));
router.get("/", getNotifications);
router.patch("/:id/read", markNotificationRead);

export default router;
