import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import {
  addTeamMember,
  listAuditLogs,
  listUsers,
  removeTeamMember,
  updateUserRole,
} from "../controllers/adminController.js";

const router = express.Router();
const adminOnly = [authenticate, requireRole("admin")];

router.get("/audit-logs", ...adminOnly, listAuditLogs);
router.get("/users", ...adminOnly, listUsers);
router.post("/team/members", ...adminOnly, addTeamMember);
router.patch("/users/:id/role", ...adminOnly, updateUserRole);
router.delete("/team/members/:id", ...adminOnly, removeTeamMember);

export default router;
