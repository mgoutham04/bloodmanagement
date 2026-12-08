// Allows requesters to create/read their requests and bank admins to manage theirs.
import { Router } from "express";
import {
  createRequest,
  cancelRequest,
  getIncomingCityRequest,
  getIncomingCityRequests,
  getRequest,
  getRequestOffers,
  respondToIncomingCityRequest,
  selectRequestOffer,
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
router.patch("/:id/cancel", requireRoles("requester"), requireObjectBody, cancelRequest);
router.get("/my-requests", requireRoles("requester"), getRequests);
router.get("/offers", requireRoles("requester"), getRequestOffers);
router.post("/:requestId/offers/:offerId/select", requireRoles("requester"), selectRequestOffer);
router.get("/incoming", requireRoles("admin"), getIncomingCityRequests);
router.get("/incoming/:recipientId", requireRoles("admin"), getIncomingCityRequest);
router.patch("/incoming/:recipientId/response", requireRoles("admin"), requireObjectBody, respondToIncomingCityRequest);
router.get("/:id", getRequest);
router.put("/:id/status", requireRoles("admin"), requireObjectBody, updateRequestStatus);
router.patch("/:id/status", requireRoles("admin"), requireObjectBody, updateRequestStatus);

export default router;
