import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from "../controllers/taskController.js";

const router = express.Router();

router.get("/", authenticate, listTasks);
router.post("/", authenticate, requireRole("admin"), createTask);
router.patch("/:id", authenticate, updateTask);
router.delete("/:id", authenticate, requireRole("admin"), deleteTask);

export default router;
