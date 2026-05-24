import { api } from "../api.js";
import { onEvent } from "../ws.js";
import { toast } from "../toast.js";

let _unsubs = [];
const _logs = new Map(); // download_id → string[]

export async function render(container) {
  container.innerHTML = `
    <div class="flex gap-8" style="margin-bottom:16px">
      <button class="btn btn-primary" id="start-btn">▶ Start Queue</button>
      <button class="btn" id="stop-btn">■ Stop</button>
      <button class="btn btn-sm" id="clear-btn">Clear Completed</button>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">Queue</span>
        <span class="text-dim text-sm" id="queue-count"></span>
      </div>
      <div id="queue-list"></div>
    </div>

    <div class="card" id="log-card" style="display:none">
      <div class="card-header"><span class="card-title">Live Output</span></div>
      <div class="log-box" id="dl-log"></div>
    </div>`;

  await loadQueue();

  document.getElementById("start-btn").onclick = async () => {
    try { await api.startDownloads(); toast("Queue started", "success"); } catch (e) { toast(e.message, "error"); }
  };

  document.getElementById("stop-btn").onclick = async () => {
    try { await api.stopDownloads(); toast("Stopped", "info"); } catch (e) { toast(e.message, "error"); }
  };

  document.getElementById("clear-btn").onclick = async () => {
    try { await api.clearCompleted(); await loadQueue(); toast("Cleared", "info"); } catch (e) { toast(e.message, "error"); }
  };

  const unStart = onEvent("download_start", (e) => {
    _logs.set(e.download_id, []);
    updateRow(e.download_id, "downloading");
    showLog(e.download_id, e.post_title);
  });

  const unProgress = onEvent("download_progress", (e) => {
    const lines = _logs.get(e.download_id) || [];
    lines.push(e.line);
    if (lines.length > 200) lines.shift();
    _logs.set(e.download_id, lines);
    const logEl = document.getElementById("dl-log");
    if (logEl && logEl.dataset.dlId == e.download_id) {
      logEl.textContent = lines.join("\n");
      logEl.scrollTop = logEl.scrollHeight;
    }
  });

  const unComplete = onEvent("download_complete", async (e) => {
    updateRow(e.download_id, e.status);
    if (e.status === "done") toast(`Download done`, "success");
    else if (e.status === "failed") toast(`Download failed: ${e.error}`, "error");
    await loadQueue();
  });

  _unsubs = [unStart, unProgress, unComplete];
}

export function cleanup() {
  _unsubs.forEach((fn) => fn());
  _unsubs = [];
}

async function loadQueue() {
  const el = document.getElementById("queue-list");
  const count = document.getElementById("queue-count");
  if (!el) return;
  try {
    const items = await api.listDownloads();
    if (count) count.textContent = `${items.length} item${items.length !== 1 ? "s" : ""}`;
    if (!items.length) {
      el.innerHTML = `<div class="empty"><p>Queue is empty. Go to Scan and add posts.</p></div>`;
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Post</th><th>Status</th><th>Added</th></tr></thead>
      <tbody>${items.map((d) => `
        <tr id="dl-row-${d.id}">
          <td class="truncate" style="max-width:360px">${esc(d.post_title || d.post_id)}</td>
          <td><span class="badge badge-${d.status}" id="dl-badge-${d.id}">${d.status}</span>
            ${d.error ? `<span class="text-error text-sm"> ${esc(d.error)}</span>` : ""}
          </td>
          <td class="text-dim text-sm">${fmtDate(d.added_at)}</td>
        </tr>`).join("")}
      </tbody>
    </table></div>`;
  } catch (e) {
    el.innerHTML = `<div class="empty"><p class="text-error">${e.message}</p></div>`;
  }
}

function updateRow(id, status) {
  const badge = document.getElementById(`dl-badge-${id}`);
  if (badge) {
    badge.className = `badge badge-${status}`;
    badge.textContent = status;
  }
}

function showLog(dlId, title) {
  const card = document.getElementById("log-card");
  const logEl = document.getElementById("dl-log");
  if (!card || !logEl) return;
  card.style.display = "";
  logEl.dataset.dlId = dlId;
  logEl.textContent = `Downloading: ${title}\n`;
  card.querySelector(".card-title").textContent = `Live Output — ${title}`;
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtDate(iso) {
  return new Date(iso).toLocaleString();
}
