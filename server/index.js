import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { GoogleGenAI } from "@google/genai";
import { rateLimit } from "express-rate-limit";
import Task from "./models/Task.js";
import {
  isPlaceholderGeminiKey,
  MAX_UPLOAD_SIZE,
  validatePrompt,
  validateUpload,
} from "./validation.js";

const app = express();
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
  "assignedEmployee",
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

function getTaskInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return Object.fromEntries(
    taskFields.filter((field) => Object.hasOwn(body, field)).map((field) => [field, body[field]]),
  );
}

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS."));
    },
  }),
);
app.use(express.json({ limit: "16kb" }));

app.post("/api/uploads", upload.single("file"), async (request, response, next) => {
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
});

const aiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many AI requests. Please try again in a minute." },
});

app.post("/api/ai/generate", aiLimiter, async (request, response) => {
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
    const text = result.text?.trim();
    if (!text) {
      return response.status(502).json({
        error: "Gemini did not return a text response.",
      });
    }
    return response.json({ response: text });
  } catch (error) {
    console.error("Gemini request failed:", error.message);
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

app.get("/api/tasks", async (_request, response, next) => {
  try {
    const tasks = await Task.find().sort({ createdAt: -1 }).lean();
    response.json({ tasks });
  } catch (error) {
    next(error);
  }
});

app.post("/api/tasks", async (request, response, next) => {
  const taskInput = getTaskInput(request.body);
  if (!taskInput) return response.status(400).json({ error: "Task details must be a JSON object." });
  try {
    const task = await Task.create(taskInput);
    return response.status(201).json({ task });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/tasks/:id", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ error: "Task ID is invalid." });
  }
  const taskInput = getTaskInput(request.body);
  if (!taskInput) return response.status(400).json({ error: "Task details must be a JSON object." });
  try {
    const task = await Task.findByIdAndUpdate(request.params.id, taskInput, {
      returnDocument: "after",
      runValidators: true,
    });
    if (!task) return response.status(404).json({ error: "Task not found." });
    return response.json({ task });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/tasks/:id", async (request, response, next) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(400).json({ error: "Task ID is invalid." });
  }
  try {
    const task = await Task.findByIdAndDelete(request.params.id);
    if (!task) return response.status(404).json({ error: "Task not found." });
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
  console.error("API request failed:", error);
  return response.status(500).json({ error: "An unexpected server error occurred." });
});

async function start() {
  await mongoose.connect(
    process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/pulseworks_ai",
  );
  app.listen(port, () => {
    console.log(`PulseWorks API listening at http://localhost:${port}`);
  });
}

export { app, start };

if (
  process.argv[1] &&
  (process.argv[1].endsWith("/server/index.js") ||
    process.argv[1].endsWith("\\server\\index.js"))
) {
  start().catch((error) => {
    console.error("Could not start PulseWorks API:", error.message);
    process.exitCode = 1;
  });
}
