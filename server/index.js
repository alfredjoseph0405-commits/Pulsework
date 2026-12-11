import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { GoogleGenAI } from "@google/genai";
import { createServer } from "node:http";
import Task from "./models/Task.js";
import User from "./models/User.js";
import Team from "./models/Team.js";
import authRouter from "./routes/auth.js";
import adminRouter from "./routes/admin.js";
import aiRateLimit from "./middleware/ai-rate-limit.js";
import { authenticate, isAuthConfigured, requireRole } from "./middleware/auth.js";
import {
  taskAccessFilter,
  validateTaskPatch,
} from "./middleware/authorize.js";
import { createRealtimeServer, emitTaskChange } from "./realtime.js";
import { sanitizeAiResponse } from "./ai/sanitize-response.js";
import {
  isPlaceholderGeminiKey,
  MAX_UPLOAD_SIZE,
  validatePrompt,
  validateUpload,
} from "./validation.js";
import { recordAuditEvent } from "./audit.js";
import {
  logRequestError,
  requestLogger,
  safeErrorMessage,
  writeStructuredLog,
} from "./logging.js";
import { getAtlasConnectionString } from "./database.js";

const app = express();
app.set("trust proxy", 1);
const port = Number(process.env.PORT ?? 3001);
const allowedOrigins = (
  process.env.CORS_ORIGIN ??
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
)
  .split(",")
  .map((origin) => origin.trim());
const taskFields = [
  "title",
  "description",
  "priority",
  "dueDate",
  "status",
  "imageUrl",
  "imageMetadata",
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE"));
    }
    return callback(null, true);
  },
});

if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

function getTaskInput(body, additionalFields = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const fields = additionalFields.length ? [...taskFields, ...additionalFields] : taskFields;
  return Object.fromEntries(
    fields.filter((field) => Object.hasOwn(body, field)).map((field) => [field, body[field]]),
  );
}

app.disable("x-powered-by");
app.use(requestLogger);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS."));
    },
    credentials: true,
  }),
);
app.use((request, response, next) => {
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
    request.headers.origin &&
    !allowedOrigins.includes(request.headers.origin)
  ) {
    return response.status(403).json({ error: "Origin is not allowed." });
  }
  return next();
});
app.use(express.json({ limit: "16kb" }));

app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);

app.post(
  "/api/uploads",
  authenticate,
  requireRole("admin", "manager"),
  upload.single("file"),
  async (request, response, next) => {
    const validationError = validateUpload(request.file);
    if (validationError) {
      return response.status(400).json({ error: validationError });
    }

    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      return response.status(503).json({
        error: "Cloudinary is not configured on the server.",
      });
    }

    try {
      const uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "pulseworks/tasks",
            resource_type: "image",
            allowed_formats: ["jpg", "jpeg", "png"],
          },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          },
        );
        stream.end(request.file.buffer);
      });

      return response.status(201).json({
        upload: {
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          format: uploaded.format,
          bytes: uploaded.bytes,
          originalName: request.file.originalname,
        },
      });
    } catch (error) {
      return next(error);
    }
  },
);

app.post("/api/ai/generate", aiRateLimit, authenticate, async (request, response) => {
  const promptError = validatePrompt(request.body?.prompt);
  if (promptError) {
    return response.status(400).json({ error: promptError });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (isPlaceholderGeminiKey(apiKey)) {
    return response.status(503).json({
      error: "Gemini is not configured. Set GEMINI_API_KEY on the server.",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash",
      contents: request.body.prompt.trim(),
    });
    const text = sanitizeAiResponse(result.text);
    if (!text) {
      return response.status(502).json({
        error: "Gemini did not return a text response.",
      });
    }
    return response.json({ response: text });
  } catch (error) {
    logRequestError(request, error);
    return response.status(502).json({
      error: "Gemini request failed. Check the server configuration and try again.",
    });
  }
});

app.get("/api/health", (_request, response) => {
  const connected = mongoose.connection.readyState === 1;
  response.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "database_unavailable",
    database: connected ? "connected" : "disconnected",
  });
});

app.get("/api/tasks", authenticate, async (request, response, next) => {
  try {
    const tasks = await Task.find(taskAccessFilter(request.teamId, request.user))
      .sort({ createdAt: -1 })
      .lean();
    response.json({ tasks });
  } catch (error) {
    next(error);
  }
});

app.post("/api/tasks", authenticate, requireRole("admin"), async (request, response, next) => {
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
});

app.patch("/api/tasks/:id", authenticate, async (request, response, next) => {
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
});

app.delete("/api/tasks/:id", authenticate, requireRole("admin"), async (request, response, next) => {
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
});

app.use((_request, response) => {
  response.status(404).json({ error: "Route not found." });
});

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return response.status(400).json({ error: "Image must be 10 MB or smaller." });
    }
    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return response.status(400).json({ error: "Only JPG and PNG images are allowed." });
    }
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((field) => field.message);
    return response.status(400).json({ error: details.join(" ") });
  }
  if (error instanceof SyntaxError && "body" in error) {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  if (error.message === "Origin is not allowed by CORS.") {
    return response.status(403).json({ error: error.message });
  }
  logRequestError(_request, error);
  return response.status(500).json({ error: "An unexpected server error occurred." });
});

async function start() {
  if (!isAuthConfigured()) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  await mongoose.connect(getAtlasConnectionString());
  const team = await Team.findOneAndUpdate(
    { slug: Team.DEFAULT_SLUG },
    { $setOnInsert: { name: "PulseWorks Team", slug: Team.DEFAULT_SLUG } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (!team.membersMigratedAt) {
    await User.updateMany(
      { $or: [{ teamId: null }, { teamId: { $exists: false } }] },
      { $set: { teamId: team._id } },
    );
    await Task.updateMany(
      { $or: [{ teamId: null }, { teamId: { $exists: false } }] },
      { $set: { teamId: team._id } },
    );
    await Team.updateOne(
      { _id: team._id, membersMigratedAt: null },
      { $set: { membersMigratedAt: new Date() } },
    );
  }
  await Task.updateMany({ status: "Pending" }, { $set: { status: "Not started" } });
  const server = createServer(app);
  const io = createRealtimeServer(server, allowedOrigins);
  app.set("io", io);
  server.listen(port, () => {
    writeStructuredLog("info", "api.started", { port });
  });
}

export { app, start };

if (
  process.argv[1] &&
  (process.argv[1].endsWith("/server/index.js") ||
    process.argv[1].endsWith("\\server\\index.js"))
) {
  start().catch((error) => {
    writeStructuredLog("error", "api.start_failed", {
      errorName: error?.name ?? "Error",
      errorMessage: safeErrorMessage(error),
      errorCode: typeof error?.code === "string" || typeof error?.code === "number"
        ? error.code
        : null,
    });
    process.exitCode = 1;
  });
}
