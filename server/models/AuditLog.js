import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: { type: String, default: "" },
    actorEmail: { type: String, default: "" },
    requestId: { type: String, default: "", maxlength: 64 },
    action: { type: String, required: true, maxlength: 80 },
    targetType: { type: String, default: "", maxlength: 40 },
    targetId: { type: String, default: "", maxlength: 100 },
    targetLabel: { type: String, default: "", maxlength: 160 },
    details: {
      changedFields: [{ type: String, maxlength: 40 }],
      previousRole: { type: String, maxlength: 20 },
      role: { type: String, maxlength: 20 },
      previousStatus: { type: String, maxlength: 30 },
      status: { type: String, maxlength: 30 },
      attemptedEmail: { type: String, maxlength: 254 },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ teamId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export default mongoose.model("AuditLog", auditLogSchema);
