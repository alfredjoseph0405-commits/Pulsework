import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import multer from "multer";
import { createServer } from "node:http";
import Task from "./models/Task.js";
import User from "./models/User.js";
import Team from "./models/Team.js";
import authRouter from "./routes/auth.js";
import adminRouter from "./routes/admin.js";
import tasksRouter from "./routes/tasks.js";
import uploadsRouter from "./routes/uploads.js";
import documentsRouter from "./routes/documents.js";
import aiRouter from "./routes/ai.js";
import healthRouter from "./routes/health.js";
import { isAuthConfigured } from "./middleware/auth.js";
import { createRealtimeServer } from "./realtime.js";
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
app.use("/api/tasks", tasksRouter);
app.use("/api/uploads", uploadsRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/ai", aiRouter);
app.use("/api/health", healthRouter);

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
