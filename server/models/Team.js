import mongoose from "mongoose";

const memberRoles = ["user", "manager", "admin"];

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true },
    membersMigratedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

teamSchema.statics.DEFAULT_SLUG = "pulseworks";
teamSchema.statics.MEMBER_ROLES = memberRoles;

export default mongoose.model("Team", teamSchema);
