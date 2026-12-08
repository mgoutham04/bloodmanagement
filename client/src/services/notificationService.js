import { apiRequest } from "./apiClient.js";

export async function getNotifications(signal) {
  return apiRequest("/notifications", { signal });
}

export async function markNotificationRead(notificationId) {
  return apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, { method: "PATCH" });
}
