const BASE = "";

async function request(method, path, body) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(BASE + path, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // Creators
  listCreators: () => request("GET", "/api/creators"),
  addCreator: (data) => request("POST", "/api/creators", data),
  deleteCreator: (id) => request("DELETE", `/api/creators/${id}`),

  // Scan
  startScan: (creatorId) => request("POST", `/api/scan/${creatorId}`),
  stopScan: (creatorId) => request("DELETE", `/api/scan/${creatorId}`),
  scanStatus: (creatorId) => request("GET", `/api/scan/${creatorId}/status`),
  getScanPosts: (creatorId) => request("GET", `/api/scan/${creatorId}/posts`),

  // Downloads
  listDownloads: (status) => request("GET", `/api/downloads${status ? `?status=${status}` : ""}`),
  enqueue: (postDbIds) => request("POST", "/api/downloads", { post_db_ids: postDbIds }),
  startDownloads: () => request("POST", "/api/downloads/start"),
  stopDownloads: () => request("POST", "/api/downloads/stop"),
  clearCompleted: () => request("DELETE", "/api/downloads/completed"),

  // Cross-check
  crosscheck: (creatorId) => request("POST", `/api/crosscheck/${creatorId}`),

  // Settings
  getSettings: () => request("GET", "/api/settings"),
  updateSettings: (updates) => request("PUT", "/api/settings", { updates }),

  // System
  restart: () => request("POST", "/api/system/restart"),
};
