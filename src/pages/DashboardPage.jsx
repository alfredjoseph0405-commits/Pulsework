import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SystemBanner from "../components/SystemBanner.jsx";
import TaskForm from "../components/TaskForm.jsx";
import DocumentWorkspace from "../components/DocumentWorkspace.jsx";
import { Button, Card } from "../components/ui.jsx";
import { adminApi, taskApi } from "../lib/api.js";
import { connectRealtime } from "../lib/realtime.js";
import { useAuth } from "../auth/AuthContext.jsx";
import LogoutButton from "../components/LogoutButton.jsx";

const statusClass = {
  "Not started": "task-status--pending",
  "In Progress": "task-status--progress",
  Completed: "task-status--completed",
};

function formatDate(value) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

function formatNotificationTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatAuditAction(action) {
  const labels = {
    "auth.registered": "Account registered",
    "auth.login_succeeded": "Signed in",
    "auth.login_failed": "Sign-in failed",
    "auth.login_denied": "Sign-in denied",
    "auth.logout": "Signed out",
    "task.created": "Task created",
    "task.updated": "Task updated",
    "task.status_updated": "Task status updated",
    "task.deleted": "Task deleted",
    "team.member_added": "Member added",
    "team.member_removed": "Member removed",
    "team.role_changed": "Member role changed",
  };
  return labels[action] ?? action;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("user");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState("connecting");

  const loadTasks = useCallback(async () => {
    setError("");
    try {
      const { tasks: results } = await taskApi.list();
      setTasks(results);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const loadUsers = useCallback(async () => {
    try {
      const { users: results } = await adminApi.listUsers();
      setUsers(results);
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLoadingAuditLogs(true);
    try {
      const { logs } = await adminApi.listAuditLogs();
      setAuditLogs(logs);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingAuditLogs(false);
    }
  }, []);

  useEffect(() => {
    const socket = connectRealtime();
    socket.on("connect", () => {
      setRealtimeStatus("connected");
      loadTasks();
    });
    socket.on("disconnect", () => setRealtimeStatus("disconnected"));
    socket.on("connect_error", () => setRealtimeStatus("disconnected"));
    socket.on("task:change", (event) => {
      if (user.role === "admin") loadAuditLogs();
      if (event.action === "removed" || event.action === "deleted") {
        setTasks((current) => current.filter((task) => task._id !== event.taskId));
        return;
      }

      const task = event.task;
      if (!task) return;
      if (user.role === "user" && String(task.assignee) !== user.id) {
        setTasks((current) => current.filter((item) => item._id !== task._id));
        return;
      }
      setTasks((current) => {
        const exists = current.some((item) => item._id === task._id);
        return exists
          ? current.map((item) => item._id === task._id ? task : item)
          : [task, ...current];
      });
    });
    socket.on("notification:new", (notification) => {
      if (!notification?.id || notification.actorId === user.id) return;
      setNotifications((current) => [
        { ...notification, read: false },
        ...current,
      ].slice(0, 20));
    });
    socket.on("team:member-change", () => {
      if (user.role === "admin") {
        loadUsers();
        loadAuditLogs();
      }
    });

    return () => socket.disconnect();
  }, [loadTasks, loadUsers, user.id, user.role]);

  useEffect(() => {
    if (user.role !== "admin") return;
    setLoadingUsers(true);
    loadUsers().finally(() => setLoadingUsers(false));
    loadAuditLogs();
  }, [loadAuditLogs, loadUsers, user.role]);

  const managesTeamTasks = user.role === "admin" || user.role === "manager";
  const canEditTaskDetails = managesTeamTasks;
  const canManageTasks = user.role === "admin";
  const unreadNotifications = notifications.filter((item) => !item.read).length;

  const stats = useMemo(
    () => ({
      total: tasks.length,
      inProgress: tasks.filter((task) => task.status === "In Progress").length,
      completed: tasks.filter((task) => task.status === "Completed").length,
    }),
    [tasks],
  );

  async function saveTask(values) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = editingTask
        ? await taskApi.update(editingTask._id, values)
        : await taskApi.create(values);
      setTasks((current) =>
        editingTask
          ? current.map((task) =>
              task._id === result.task._id ? result.task : task,
            )
          : [result.task, ...current],
      );
      await loadTasks();
      if (user.role === "admin") await loadAuditLogs();
      setEditingTask(null);
      setNotice(editingTask ? "Task updated successfully." : "Task created successfully.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await taskApi.remove(task._id);
      setTasks((current) => current.filter((item) => item._id !== task._id));
      if (user.role === "admin") await loadAuditLogs();
      setNotice("Task deleted.");
      if (editingTask?._id === task._id) setEditingTask(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateUserRole(targetUser, role) {
    setError("");
    setNotice("");
    try {
      const { user: updatedUser } = await adminApi.updateUserRole(targetUser.id, role);
      setUsers((current) =>
        current.map((item) => item.id === updatedUser.id ? updatedUser : item),
      );
      await loadAuditLogs();
      setNotice(`${updatedUser.name}'s role changed to ${updatedUser.role}.`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function addTeamMember(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setAddingMember(true);
    try {
      const { user: member } = await adminApi.addTeamMember(newMemberEmail, newMemberRole);
      setUsers((current) =>
        current.map((item) => item.email === member.email ? member : item),
      );
      await loadAuditLogs();
      setNewMemberEmail("");
      setNewMemberRole("user");
      setNotice(`${member.name} was added to the team as ${member.role}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAddingMember(false);
    }
  }

  async function removeTeamMember(targetUser) {
    if (!window.confirm(`Remove ${targetUser.name} from this team? Their account and task history will remain.`)) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await adminApi.removeTeamMember(targetUser.id);
      setUsers((current) =>
        current.map((item) =>
          item.id === targetUser.id ? { ...item, isMember: false, role: "user" } : item,
        ),
      );
      await loadAuditLogs();
      setNotice(`${targetUser.name} was removed from the team. Their account was not deleted.`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateTaskStatus(task, status) {
    setError("");
    setNotice("");
    try {
      const { task: updatedTask } = await taskApi.update(task._id, { status });
      setTasks((current) =>
        current.map((item) => item._id === updatedTask._id ? updatedTask : item),
      );
      setNotice(`Task status changed to ${status}.`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <Link to="/" className="brand dashboard-brand">
          <span className="brand-mark" aria-hidden="true">
            <span /><span /><span />
          </span>
          <span>
            pulseworks<span className="brand-suffix">.ai</span>
          </span>
        </Link>
        <p className="sidebar-label">WORKSPACE</p>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <a className="sidebar-link sidebar-link--active" href="#overview">
            <span>◫</span> {managesTeamTasks ? "Team overview" : "Overview"}
          </a>
          <a className="sidebar-link" href="#tasks">
            <span>☷</span> {managesTeamTasks ? "Team tasks" : "My tasks"}
            <span className="sidebar-count">{stats.total}</span>
          </a>
          <a className="sidebar-link" href="#documents">
            <span>▤</span> Team documents
          </a>
          <Link className="sidebar-link" to="/assistant">
            <span>✦</span> AI assistant
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span className="profile-avatar">
              {user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </span>
            <span><strong>{user.name}</strong><small>{user.role}</small></span>
          </div>
          <LogoutButton />
          <Link to="/" className="sidebar-home">← Return to home</Link>
        </div>
      </aside>

      <main className="dashboard-main">
        <SystemBanner
          appName="PulseWorks-AI"
          environment={import.meta.env.MODE}
          status={error ? "degraded" : "operational"}
        />
        <div className="dashboard-content" id="overview">
          <div className="dashboard-welcome">
            <div>
              <p className="section-kicker">TEAM WORKSPACE</p>
              <h1>Team workspace <span>✳</span></h1>
              <p>Here’s what’s happening across your team today.</p>
            </div>
            <div className="dashboard-welcome__tools">
              <span className={`realtime-status realtime-status--${realtimeStatus}`} role="status">
                {realtimeStatus === "connected" ? "Live updates on" : "Reconnecting live updates…"}
              </span>
              <button
                type="button"
                className="notification-trigger"
                aria-expanded={notificationsOpen}
                aria-controls="notification-panel"
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                Notifications
                {unreadNotifications > 0 && (
                  <span className="notification-count" aria-label={`${unreadNotifications} unread`}>
                    {unreadNotifications}
                  </span>
                )}
              </button>
              <span className="today-date">
                {new Intl.DateTimeFormat(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                }).format(new Date())}
              </span>
              {notificationsOpen && (
                <section className="notification-panel" id="notification-panel" aria-label="Notifications">
                  <div className="notification-panel__heading">
                    <h2>Notifications</h2>
                    <div>
                      <button
                        type="button"
                        onClick={() => setNotifications((current) =>
                          current.map((item) => ({ ...item, read: true })),
                        )}
                        disabled={unreadNotifications === 0}
                      >
                        Mark all read
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotifications([])}
                        disabled={notifications.length === 0}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="notification-empty">You’re all caught up.</p>
                  ) : (
                    <ul className="notification-list">
                      {notifications.map((item) => (
                        <li
                          className={`notification-item ${item.read ? "" : "notification-item--unread"}`}
                          key={item.id}
                        >
                          <span>{item.message}</span>
                          <time dateTime={item.createdAt}>{formatNotificationTime(item.createdAt)}</time>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          </div>

          <DocumentWorkspace />

          {error && <div className="notice notice--error" role="alert">{error}</div>}
          {notice && <div className="notice notice--success" role="status">{notice}</div>}

          <section className="stats-grid" aria-label="Task summary">
            <Card className="stat-card">
              <span className="stat-icon stat-icon--teal">▦</span>
              <span className="stat-label">Total tasks</span>
              <strong>{stats.total}</strong>
              <small>Across your workspace</small>
            </Card>
            <Card className="stat-card">
              <span className="stat-icon stat-icon--violet">◷</span>
              <span className="stat-label">In progress</span>
              <strong>{stats.inProgress}</strong>
              <small>Moving forward</small>
            </Card>
            <Card className="stat-card">
              <span className="stat-icon stat-icon--green">✓</span>
              <span className="stat-label">Completed</span>
              <strong>{stats.completed}</strong>
              <small>Nice work, team</small>
            </Card>
          </section>

          <section className="workspace-grid">
            <Card className={`task-list-card ${canEditTaskDetails ? "" : "task-list-card--full"}`} id="tasks">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">STAY ON TOP OF IT</p>
                  <h2>Team tasks</h2>
                </div>
                <span className="task-count">{stats.total} total</span>
              </div>
              {loading ? (
                <div className="empty-state">Loading your tasks…</div>
              ) : tasks.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">✳</span>
                  <h3>Your team task list starts here</h3>
                  <p>Create a task and give your team a clear next step.</p>
                </div>
              ) : (
                <div className="task-list">
                  {tasks.map((task) => (
                    <article className="task-row" key={task._id}>
                      <span className={`task-status-dot ${statusClass[task.status]}`} />
                      <div className="task-row__main">
                        <h3>{task.title}</h3>
                        <p>{task.description}</p>
                        {task.imageUrl && (
                          <img
                            className="task-attachment"
                            src={task.imageUrl}
                            alt={`Attachment for ${task.title}`}
                            loading="lazy"
                          />
                        )}
                        <div className="task-meta">
                          <span>{task.assignedEmployee}</span>
                          <span>Due {formatDate(task.dueDate)}</span>
                        </div>
                      </div>
                      <div className="task-row__side">
                        {user.role === "user" ? (
                          <label className="task-status-control">
                            <span className="sr-only">Status for {task.title}</span>
                            <select
                              className={`form-control status-pill ${statusClass[task.status]}`}
                              value={task.status}
                              onChange={(event) => updateTaskStatus(task, event.target.value)}
                            >
                              <option value="Not started">Not started</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </label>
                        ) : (
                          <span className={`status-pill ${statusClass[task.status]}`}>
                            {task.status}
                          </span>
                        )}
                        <span className={`priority-pill priority-pill--${task.priority.toLowerCase()}`}>
                          {task.priority}
                        </span>
                        <div className="task-actions">
                          {canEditTaskDetails && (
                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              aria-label={`Edit ${task.title}`}
                            >
                              Edit
                            </button>
                          )}
                          {canManageTasks && (
                            <button
                              type="button"
                              className="delete-action"
                              onClick={() => deleteTask(task)}
                              aria-label={`Delete ${task.title}`}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Card>

            {(canManageTasks || (canEditTaskDetails && editingTask)) && (
            <Card className="create-task-card">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">{editingTask ? "KEEP IT MOVING" : "MAKE IT HAPPEN"}</p>
                  <h2>{editingTask ? "Edit task" : "Create a task"}</h2>
                </div>
                {editingTask && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="compact-button"
                    onClick={() => setEditingTask(null)}
                  >
                    Clear
                  </Button>
                )}
              </div>
              <p className="form-intro">
                {editingTask
                  ? "Update the task details below."
                  : "Capture the next step so everyone knows what matters."}
              </p>
              <TaskForm
                key={editingTask?._id ?? "new-task"}
                task={editingTask}
                members={users.filter((item) => item.isMember)}
                canAssign={canManageTasks}
                onSubmit={saveTask}
                onCancel={editingTask ? () => setEditingTask(null) : undefined}
                isSaving={saving}
              />
            </Card>
            )}
          </section>
          {user.role === "admin" && (
            <>
            <Card className="admin-users-panel">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">ADMINISTRATION</p>
                  <h2>Manage team members</h2>
                </div>
                <span className="task-count">{users.length} users</span>
              </div>
              {loadingUsers ? (
                <div className="empty-state">Loading users…</div>
              ) : users.length === 0 ? (
                <div className="empty-state">No registered accounts found.</div>
              ) : (
                <div className="admin-users-list">
                  <form className="admin-add-member" onSubmit={addTeamMember}>
                    <label className="admin-role-field">
                      <span className="sr-only">Registered account to add</span>
                      <select
                        className="form-control"
                        value={newMemberEmail}
                        onChange={(event) => setNewMemberEmail(event.target.value)}
                        required
                      >
                        <option value="">Select a registered account</option>
                        {users.filter((item) => !item.isMember).map((item) => (
                          <option key={item.id} value={item.email}>{item.name} ({item.email})</option>
                        ))}
                      </select>
                    </label>
                    <label className="admin-role-field">
                      <span className="sr-only">Role for new team member</span>
                      <select
                        className="form-control"
                        value={newMemberRole}
                        onChange={(event) => setNewMemberRole(event.target.value)}
                      >
                        <option value="user">User</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                    <Button type="submit" disabled={addingMember || !users.some((item) => !item.isMember)}>
                      {addingMember ? "Adding…" : "Add to team"}
                    </Button>
                  </form>
                  {users.map((targetUser) => (
                    <div className="admin-user-row" key={targetUser.id}>
                      <div className="admin-user-details">
                        <strong>{targetUser.name}</strong>
                        <span>{targetUser.email} · {targetUser.isMember ? "Team member" : "Not on team"}</span>
                      </div>
                      {targetUser.isMember && (
                        <div className="admin-user-actions">
                          <label className="admin-role-field">
                            <span className="sr-only">Role for {targetUser.name}</span>
                            <select
                              className="form-control"
                              value={targetUser.role}
                              disabled={targetUser.id === user.id}
                              onChange={(event) => updateUserRole(targetUser, event.target.value)}
                            >
                              <option value="user">User</option>
                              <option value="manager">Manager</option>
                              <option value="admin">Admin</option>
                            </select>
                          </label>
                          {targetUser.id !== user.id && (
                            <Button
                              type="button"
                              variant="danger"
                              className="admin-remove-member"
                              onClick={() => removeTeamMember(targetUser)}
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="admin-users-panel audit-log-panel">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">ACCOUNTABILITY</p>
                  <h2>Audit log</h2>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="compact-button"
                  onClick={loadAuditLogs}
                  disabled={loadingAuditLogs}
                >
                  {loadingAuditLogs ? "Loading…" : "Refresh"}
                </Button>
              </div>
              {loadingAuditLogs && auditLogs.length === 0 ? (
                <div className="empty-state">Loading audit events…</div>
              ) : auditLogs.length === 0 ? (
                <div className="empty-state">No audit events have been recorded yet.</div>
              ) : (
                <ul className="audit-log-list">
                  {auditLogs.map((entry) => (
                    <li className="audit-log-entry" key={entry._id}>
                      <div>
                        <strong>{formatAuditAction(entry.action)}</strong>
                        <span>
                          {entry.actorName || entry.actorEmail || "Unknown account"}
                          {entry.actorName && entry.actorEmail ? ` · ${entry.actorEmail}` : ""}
                        </span>
                        {(entry.targetLabel || entry.details?.attemptedEmail) && (
                          <small>
                            {entry.details?.previousStatus && entry.details?.status
                              ? `${entry.details.previousStatus} → ${entry.details.status}`
                              : entry.details?.previousRole && entry.details?.role
                                ? `${entry.details.previousRole} → ${entry.details.role}`
                                : entry.targetLabel || entry.details?.attemptedEmail}
                          </small>
                        )}
                      </div>
                      <time dateTime={entry.createdAt}>
                        {new Date(entry.createdAt).toLocaleString()}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            </>
          )}
          <footer className="dashboard-footer">
            <span>Keep the momentum going.</span>
            <span>PulseWorks-AI · Your work, in a better flow</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
