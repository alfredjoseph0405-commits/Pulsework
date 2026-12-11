export function canManageTaskDetails(role) {
  return role === "admin" || role === "manager";
}

export function taskAccessFilter(teamId, user) {
  return user.role === "user"
    ? { teamId, assignee: user._id }
    : { teamId };
}

export function validateTaskPatch(role, body) {
  if (canManageTaskDetails(role)) return null;
  if (role !== "user") return "You are not allowed to update tasks.";
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !Object.hasOwn(body, "status")
  ) {
    return "Users can only update a task's status.";
  }
  if (!["Not started", "In Progress", "Completed"].includes(body.status)) {
    return "Status must be Not started, In Progress, or Completed.";
  }
  return null;
}
