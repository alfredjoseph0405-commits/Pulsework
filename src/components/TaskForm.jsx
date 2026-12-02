import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { taskSchema } from "../lib/task-schema.js";
import { Button, Input, Label } from "./ui.jsx";

const employees = [
  "Alex Morgan",
  "Jordan Lee",
  "Sam Taylor",
  "Riley Chen",
  "Casey Patel",
];

const emptyTask = {
  title: "",
  description: "",
  assignedEmployee: "",
  priority: "",
  dueDate: "",
  status: "",
};

function FieldError({ children }) {
  return children ? (
    <span className="field-error" role="alert">
      {children}
    </span>
  ) : null;
}

export default function TaskForm({
  task,
  onSubmit,
  onCancel,
  isSaving = false,
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: task ?? emptyTask,
  });

  useEffect(() => {
    reset(task ?? emptyTask);
  }, [task, reset]);

  return (
    <form
      className="task-form"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      <div className="form-grid">
        <div className="form-field form-field--wide">
          <Label htmlFor="task-title">Task title</Label>
          <Input
            id="task-title"
            placeholder="e.g. Prepare Q3 campaign brief"
            maxLength={120}
            aria-invalid={Boolean(errors.title)}
            {...register("title")}
          />
          <FieldError>{errors.title?.message}</FieldError>
        </div>

        <div className="form-field">
          <Label htmlFor="task-employee">Assigned employee</Label>
          <select
            id="task-employee"
            className="form-control"
            aria-invalid={Boolean(errors.assignedEmployee)}
            {...register("assignedEmployee")}
          >
            <option value="">Select a teammate</option>
            {employees.map((employee) => (
              <option key={employee} value={employee}>
                {employee}
              </option>
            ))}
          </select>
          <FieldError>{errors.assignedEmployee?.message}</FieldError>
        </div>

        <div className="form-field">
          <Label htmlFor="task-due-date">Due date</Label>
          <Input
            id="task-due-date"
            type="date"
            aria-invalid={Boolean(errors.dueDate)}
            {...register("dueDate")}
          />
          <FieldError>{errors.dueDate?.message}</FieldError>
        </div>

        <div className="form-field">
          <Label htmlFor="task-priority">Priority</Label>
          <select
            id="task-priority"
            className="form-control"
            aria-invalid={Boolean(errors.priority)}
            {...register("priority")}
          >
            <option value="">Select priority</option>
            {["Low", "Medium", "High"].map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
          <FieldError>{errors.priority?.message}</FieldError>
        </div>

        <div className="form-field">
          <Label htmlFor="task-status">Task status</Label>
          <select
            id="task-status"
            className="form-control"
            aria-invalid={Boolean(errors.status)}
            {...register("status")}
          >
            <option value="">Select status</option>
            {["Pending", "In Progress", "Completed"].map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          <FieldError>{errors.status?.message}</FieldError>
        </div>

        <div className="form-field form-field--wide">
          <Label htmlFor="task-description">Description</Label>
          <textarea
            id="task-description"
            className="form-control form-control--textarea"
            placeholder="Add context and helpful details for the assignee..."
            maxLength={2000}
            aria-invalid={Boolean(errors.description)}
            {...register("description")}
          />
          <FieldError>{errors.description?.message}</FieldError>
        </div>
      </div>

      <div className="form-actions">
        {onCancel && (
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : task ? "Save changes" : "Create task"}
        </Button>
      </div>
    </form>
  );
}
