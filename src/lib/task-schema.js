import { z } from "zod";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Task title must be at least 3 characters.")
    .max(120, "Task title must be 120 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(1, "Please add a task description.")
    .max(2000, "Description must be 2,000 characters or fewer."),
  assignee: z.string().optional().default(""),
  priority: z.enum(["Low", "Medium", "High"], {
    error: "Choose a priority.",
  }),
  dueDate: z
    .string()
    .regex(datePattern, "Choose a valid due date.")
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, "Choose a valid due date."),
  status: z.enum(["Not started", "In Progress", "Completed"], {
    error: "Choose a task status.",
  }),
  imageUrl: z
    .string()
    .url("Task image URL must be valid.")
    .or(z.literal(""))
    .default(""),
  imageMetadata: z.object({
    publicId: z.string().default(""),
    format: z.string().default(""),
    bytes: z.number().default(0),
    originalName: z.string().default(""),
  }).optional(),
});

export const adminTaskSchema = taskSchema.extend({
  assignee: z.string().min(1, "Choose a team member."),
});
