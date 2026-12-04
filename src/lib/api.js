const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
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
