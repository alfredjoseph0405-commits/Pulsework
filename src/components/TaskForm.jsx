import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { adminTaskSchema, taskSchema } from "../lib/task-schema.js";
import { uploadApi } from "../lib/api.js";
import { Button, Input, Label } from "./ui.jsx";

const maxImageSize = 10 * 1024 * 1024;

const emptyTask = {
  title: "",
  description: "",
  assignee: "",
  priority: "",
  dueDate: "",
  status: "",
  imageUrl: "",
};

function getTaskFormValues(task) {
  if (!task) return emptyTask;
  return {
    ...task,
    assignee: task.assignee?.toString?.() ?? "",
  };
}

function FieldError({ children }) {
  return children ? (
    <span className="field-error" role="alert">
      {children}
    </span>
  ) : null;
}

export default function TaskForm({
  task,
  members = [],
  canAssign = false,
  onSubmit,
  onCancel,
  isSaving = false,
}) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(canAssign ? adminTaskSchema : taskSchema),
    defaultValues: getTaskFormValues(task),
  });
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const imageUrl = watch("imageUrl") ?? "";

  useEffect(() => {
    reset(getTaskFormValues(task));
  }, [task, reset]);

  async function handleImageChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadError("");
    setUploadSuccess("");
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setUploadError("Choose a JPG or PNG image.");
      event.target.value = "";
      return;
    }
    if (file.size > maxImageSize) {
      setUploadError("Image must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }

    setIsUploadingImage(true);
    try {
      const upload = await uploadApi.upload(file);
      setValue("imageUrl", upload.url, { shouldDirty: true, shouldValidate: true });
      setValue("imageMetadata", upload, { shouldDirty: true });
      setUploadSuccess("Image uploaded successfully.");
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setIsUploadingImage(false);
      event.target.value = "";
    }
  }

  function removeImage() {
    setValue("imageUrl", "", { shouldDirty: true, shouldValidate: true });
    setValue("imageMetadata", undefined, { shouldDirty: true });
    setUploadError("");
    setUploadSuccess("");
  }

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
          {canAssign ? (
            <>
              <Label htmlFor="task-assignee">Assign to</Label>
              <select
                id="task-assignee"
                className="form-control"
                aria-invalid={Boolean(errors.assignee)}
                required
                {...register("assignee")}
              >
                <option value="">Select a team user</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.email})
                  </option>
                ))}
              </select>
              <FieldError>{errors.assignee?.message}</FieldError>
            </>
          ) : (
            <>
              <Label>Assigned to</Label>
              <p className="assigned-employee-value">
                {task?.assignedEmployee || "Select an assignee"}
              </p>
            </>
          )}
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
            {["Not started", "In Progress", "Completed"].map((status) => (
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

        <div className="form-field form-field--wide">
          <Label htmlFor="task-image">Task image (optional)</Label>
          <Input
            id="task-image"
            type="file"
            accept="image/jpeg,image/png"
            disabled={isUploadingImage || isSaving}
            onChange={handleImageChange}
          />
          <p className="image-upload-help">
            {isUploadingImage
              ? "Uploading image..."
              : "Choose a JPG or PNG up to 10 MB. It will be stored in Cloudinary."}
          </p>
          {uploadError && <FieldError>{uploadError}</FieldError>}
          {uploadSuccess && <span className="upload-success" role="status">{uploadSuccess}</span>}
          {imageUrl && (
            <div className="task-image-preview">
              <img src={imageUrl} alt="Task attachment preview" />
              <Button
                type="button"
                variant="secondary"
                onClick={removeImage}
                disabled={isUploadingImage || isSaving}
              >
                Remove image
              </Button>
            </div>
          )}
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
        <Button type="submit" disabled={isSaving || isUploadingImage}>
          {isSaving
            ? "Saving..."
            : isUploadingImage
              ? "Uploading image..."
              : task
                ? "Save changes"
                : "Create task"}
        </Button>
      </div>
    </form>
  );
}
