import mongoose from "mongoose";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { taskAccessFilter, validateTaskPatch } from "../middleware/authorize.js";
import { emitTaskChange } from "../realtime.js";
import { recordAuditEvent } from "../audit.js";

const taskFields = [
  "title",
  "description",
  "priority",
  "dueDate",
  "status",
  "imageUrl",
  "imageMetadata",
];

function getTaskInput(body, additionalFields = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const fields = additionalFields.length ? [...taskFields, ...additionalFields] : taskFields;
  return Object.fromEntries(
    fields.filter((field) => Object.hasOwn(body, field)).map((field) => [field, body[field]]),
  );
}

export async function listTasks(request, response, next) {
  try {
    const tasks = await Task.find(taskAccessFilter(request.teamId, request.user))
      .sort({ createdAt: -1 })
      .lean();
    response.json({ tasks });
  } catch (error) {
    next(error);
  }
}

export async function createTask(request, response, next) {
  const taskInput = getTaskInput(request.body, ["assignee"]);
  if (!taskInput || typeof taskInput.assignee !== "string" || !mongoose.isValidObjectId(taskInput.assignee)) {
    return response.status(400).json({ error: "Choose a valid team user to assign this task to." });
  }
  try {
    const assignee = await User.findOne({
      _id: taskInput.assignee,
      teamId: request.teamId,
    }).select("_id name");
    if (!assignee) {
      return response.status(400).json({ error: "Tasks can only be assigned to an active team member." });
    }
    const task = await Task.create({
      ...taskInput,
      assignedEmployee: assignee.name,
      teamId: request.teamId,
      owner: request.user._id,
    });
    await recordAuditEvent(request, {
      action: "task.created",
      targetType: "task",
      targetId: task._id,
      targetLabel: task.title,
      details: { changedFields: Object.keys(taskInput) },
    });
    emitTaskChange(request.app.get("io"), "created", task, {
      actorId: request.user._id,
    });
    return response.status(201).json({ task });
  } catch (error) {
    return next(error);
  }
}

export async function updateTask(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ error: "Task ID is invalid." });
  }
  const permissionError = validateTaskPatch(request.user.role, request.body);
  if (permissionError) return response.status(403).json({ error: permissionError });
  if (
    !request.body ||
    typeof request.body !== "object" ||
    Array.isArray(request.body)
  ) {
    return response.status(400).json({ error: "Task details must be a JSON object." });
  }
  const taskInput = request.user.role === "user"
    ? { status: request.body.status }
    : getTaskInput(request.body, request.user.role === "admin" ? ["assignee"] : []);
  if (!taskInput || Object.keys(taskInput).length === 0) {
    return response.status(400).json({ error: "Provide at least one valid task field." });
  }
  try {
    const taskFilter = {
      _id: request.params.id,
      ...taskAccessFilter(request.teamId, request.user),
    };
    const existingTask = await Task.findOne(taskFilter).select("assignee status").lean();
    if (!existingTask) return response.status(404).json({ error: "Task not found." });

    if (request.user.role === "admin" && Object.hasOwn(taskInput, "assignee")) {
      if (!mongoose.isValidObjectId(taskInput.assignee)) {
        return response.status(400).json({ error: "Choose a valid team user to assign this task to." });
      }
      const assignee = await User.findOne({
        _id: taskInput.assignee,
        teamId: request.teamId,
      }).select("_id name");
      if (!assignee) {
        return response.status(400).json({ error: "Tasks can only be assigned to an active team member." });
      }
      taskInput.assignedEmployee = assignee.name;
    }

    const task = await Task.findOneAndUpdate(
      taskFilter,
      taskInput,
      {
        returnDocument: "after",
        runValidators: true,
      },
    );
    if (!task) return response.status(404).json({ error: "Task not found." });
    const changedFields = Object.keys(taskInput);
    await recordAuditEvent(request, {
      action: changedFields.length === 1 && changedFields[0] === "status"
        ? "task.status_updated"
        : "task.updated",
      targetType: "task",
      targetId: task._id,
      targetLabel: task.title,
      details: {
        changedFields,
        previousStatus: existingTask.status,
        status: task.status,
      },
    });
    emitTaskChange(
      request.app.get("io"),
      "updated",
      task,
      {
        actorId: request.user._id,
        previousAssigneeId: existingTask.assignee,
        previousStatus: existingTask.status,
      },
    );
    return response.json({ task });
  } catch (error) {
    return next(error);
  }
}

export async function deleteTask(request, response, next) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ error: "Task ID is invalid." });
  }
  try {
    const task = await Task.findOneAndDelete({
      _id: request.params.id,
      teamId: request.teamId,
    });
    if (!task) return response.status(404).json({ error: "Task not found." });
    await recordAuditEvent(request, {
      action: "task.deleted",
      targetType: "task",
      targetId: task._id,
      targetLabel: task.title,
    });
    emitTaskChange(request.app.get("io"), "deleted", task, {
      actorId: request.user._id,
    });
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
}
