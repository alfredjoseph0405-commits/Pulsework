import { rateLimit } from "express-rate-limit";

const aiRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many AI requests. Please try again in a minute." },
});

export default aiRateLimit;
