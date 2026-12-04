import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SystemBanner from "../components/SystemBanner.jsx";
import TaskForm from "../components/TaskForm.jsx";
import { Button, Card } from "../components/ui.jsx";
import { taskApi } from "../lib/api.js";

const statusClass = {
  Pending: "task-status--pending",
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

export default function DashboardPage() {
  const [tasks, setTasks] = useState([]);
  const [editingTask, setEditingTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
      setNotice("Task deleted.");
      if (editingTask?._id === task._id) setEditingTask(null);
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
            <span>◫</span> Overview
          </a>
          <a className="sidebar-link" href="#tasks">
            <span>☷</span> My tasks
            <span className="sidebar-count">{stats.total}</span>
          </a>
          <Link className="sidebar-link" to="/assistant">
            <span>✦</span> AI assistant
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span className="profile-avatar">PW</span>
            <span><strong>PulseWorks team</strong><small>Workspace</small></span>
            <span className="profile-menu">•••</span>
          </div>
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
              <p className="section-kicker">YOUR WORKSPACE</p>
              <h1>Good morning, team <span>✳</span></h1>
              <p>Here’s what’s happening across your work today.</p>
            </div>
            <span className="today-date">
              {new Intl.DateTimeFormat(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              }).format(new Date())}
            </span>
          </div>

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
            <Card className="task-list-card" id="tasks">
              <div className="card-heading">
                <div>
                  <p className="section-kicker">STAY ON TOP OF IT</p>
                  <h2>Your tasks</h2>
                </div>
                <span className="task-count">{stats.total} total</span>
              </div>
              {loading ? (
                <div className="empty-state">Loading your tasks…</div>
              ) : tasks.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">✳</span>
                  <h3>Your task list starts here</h3>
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
                        <span className={`status-pill ${statusClass[task.status]}`}>
                          {task.status}
                        </span>
                        <span className={`priority-pill priority-pill--${task.priority.toLowerCase()}`}>
                          {task.priority}
                        </span>
                        <div className="task-actions">
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            aria-label={`Edit ${task.title}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="delete-action"
                            onClick={() => deleteTask(task)}
                            aria-label={`Delete ${task.title}`}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </Card>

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
                onSubmit={saveTask}
                onCancel={editingTask ? () => setEditingTask(null) : undefined}
                isSaving={saving}
              />
            </Card>
          </section>
          <footer className="dashboard-footer">
            <span>Keep the momentum going.</span>
            <span>PulseWorks-AI · Your work, in a better flow</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
