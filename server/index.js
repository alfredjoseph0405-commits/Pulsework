import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import Task from "./models/Task.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const allowedOrigins = (
  process.env.CORS_ORIGIN ??
  "http://localhost:5173,http://127.0.0.1:5173"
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
];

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

start().catch((error) => {
  console.error("Could not start PulseWorks API:", error.message);
  process.exitCode = 1;
});
