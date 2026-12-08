import { apiRequest } from "./apiClient.js";

export async function login(email, password) {
  return apiRequest("/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export async function register(account) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: account,
  });
}

export async function getCurrentUser() {
  return apiRequest("/auth/me");
}
