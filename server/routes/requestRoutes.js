// Allows requesters to create/read their requests and bank admins to manage theirs.
import { Router } from "express";
import {
  confirmBloodIssue,
  createRequest,
  getRequest,
  getRequests,
  updateRequestStatus,
} from "../controllers/requestController.js";
import { authenticateToken, requireRoles } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";
import { requireObjectBody } from "../utils/http.js";

const router = Router();
router.use(requireDatabase, authenticateToken);
router.get("/", getRequests);
router.post("/", requireRoles("requester"), requireObjectBody, createRequest);
router.get("/:id", getRequest);
router.patch("/:id/status", requireRoles("admin"), requireObjectBody, updateRequestStatus);
router.post("/:id/confirm-issue", requireRoles("admin"), requireObjectBody, confirmBloodIssue);

export default router;
