export const apiBaseUrl = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api")
).replace(/\/+$/, "");
export const apiSocketUrl = new URL(apiBaseUrl, window.location.origin).origin;

export async function apiRequest(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const token = sessionStorage.getItem("sbb-auth-token");
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error("Server is not running");
  }

  let result = {};
  try {
    result = await response.json();
  } catch {
    if (response.ok) throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) {
    if (response.status === 503) throw new Error("Database connection failed");
    throw new Error(result.message || `Request failed with status ${response.status}.`);
  }
  return result;
}
