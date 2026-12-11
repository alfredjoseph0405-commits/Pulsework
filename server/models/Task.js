import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    assignedEmployee: { type: String, required: true, trim: true },
    priority: { type: String, required: true, enum: ["Low", "Medium", "High"] },
    dueDate: {
      type: String,
      required: true,
      validate: {
        validator: (value) =>
          /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()) &&
          new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value,
        message: "Due date must be a valid YYYY-MM-DD date.",
      },
    },
    status: {
      type: String,
      required: true,
      enum: ["Not started", "In Progress", "Completed"],
    },
    imageUrl: { type: String, trim: true, default: "" },
    imageMetadata: {
      publicId: { type: String, trim: true, default: "" },
      format: { type: String, trim: true, default: "" },
      bytes: { type: Number, min: 0, default: 0 },
      originalName: { type: String, trim: true, default: "" },
    },
  },
  { timestamps: true },
);

export default mongoose.model("Task", taskSchema);
