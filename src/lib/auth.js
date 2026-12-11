const API_BASE = import.meta.env.VITE_API_URL ?? "";

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}/api/auth${path}`, {
      ...options,
      credentials: "include",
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

  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error ?? `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

export const authApi = {
  register: (details) =>
    request("/register", { method: "POST", body: JSON.stringify(details) }),
  login: (credentials) =>
    request("/login", { method: "POST", body: JSON.stringify(credentials) }),
  me: () => request("/me"),
  logout: () => request("/logout", { method: "POST" }),
};
