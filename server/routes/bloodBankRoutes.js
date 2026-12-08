import { Router } from "express";
import {
  getMyBloodBankProfile,
  syncMyCityRequests,
  updateMyBloodBankProfile,
  verifyMyBloodBankForDemo,
} from "../controllers/bloodBankController.js";
import { authenticateToken, requireRoles } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";
import { requireObjectBody } from "../utils/http.js";

const router = Router();
router.use(requireDatabase, authenticateToken, requireRoles("admin"));
router.get("/profile", getMyBloodBankProfile);
router.put("/profile", requireObjectBody, updateMyBloodBankProfile);
router.post("/profile/demo-verify", requireObjectBody, verifyMyBloodBankForDemo);
router.post("/me/sync-city-requests", requireObjectBody, syncMyCityRequests);

export default router;
