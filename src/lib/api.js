const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function request(path, options = {}) {
  let response;
  try {
    const isFormData =
      typeof FormData !== "undefined" && options.body instanceof FormData;
    response = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body && !isFormData
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      "Could not reach the API. Start the Express server and check your connection.",
    );
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error ?? `Request failed (${response.status}).`);
  }
  return result;
}

export const taskApi = {
  list: () => request("/tasks"),
  create: (task) =>
    request("/tasks", { method: "POST", body: JSON.stringify(task) }),
  update: (id, task) =>
    request(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(task) }),
  remove: (id) => request(`/tasks/${id}`, { method: "DELETE" }),
};

export const uploadApi = {
  upload: async (file) => {
    const body = new FormData();
    body.append("file", file);
    let response;
    try {
      response = await fetch(`${API_BASE}/api/uploads`, {
        method: "POST",
        body,
        credentials: "include",
      });
    } catch {
      throw new Error(
        "Could not reach the API. Start the Express server and check your connection.",
      );
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error ?? `Upload failed (${response.status}).`);
    }
    return result.upload;
  },
};

export const aiApi = {
  generate: (prompt) =>
    request("/ai/generate", {
      method: "POST",
      body: JSON.stringify({ prompt }),
    }),
};

export const documentApi = {
  list: () => request("/documents"),
  upload: (file) => {
    const body = new FormData();
    body.append("file", file);
    return request("/documents", { method: "POST", body });
  },
  ask: (question) =>
    request("/documents/ask", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
  view: async (documentId) => {
    let response;
    try {
      response = await fetch(
        `${API_BASE}/api/documents/${encodeURIComponent(documentId)}/view`,
        { credentials: "include" },
      );
    } catch {
      throw new Error(
        "Could not reach the API. Check your connection and try again.",
      );
    }
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error ?? `Could not open PDF (${response.status}).`);
    }
    return URL.createObjectURL(await response.blob());
  },
};

export const adminApi = {
  listUsers: () => request("/admin/users"),
  listAuditLogs: () => request("/admin/audit-logs"),
  updateUserRole: (id, role) =>
    request(`/admin/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  addTeamMember: (email, role) =>
    request("/admin/team/members", {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),
  removeTeamMember: (id) =>
    request(`/admin/team/members/${id}`, { method: "DELETE" }),
};
