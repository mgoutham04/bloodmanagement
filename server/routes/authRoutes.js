// Exposes registration, sign-in, and authenticated current-user endpoints.
import { Router } from "express";
import { getCurrentUser, loginUser, registerUser } from "../controllers/authController.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { requireDatabase } from "../middleware/databaseMiddleware.js";
import { requireObjectBody } from "../utils/http.js";

const router = Router();
router.use(requireDatabase);
router.post("/register", requireObjectBody, registerUser);
router.post("/login", requireObjectBody, loginUser);
router.get("/me", authenticateToken, getCurrentUser);

export default router;
