import { api } from "../api.js";

export async function render(container) {
  container.innerHTML = `<div class="stats-grid" id="stats"></div>
    <div class="card">
      <div class="card-header"><span class="card-title">Recent Downloads</span></div>
      <div id="recent-dl"></div>
    </div>`;

  try {
    const [creators, downloads] = await Promise.all([
      api.listCreators(),
      api.listDownloads(),
    ]);

    const done   = downloads.filter((d) => d.status === "done").length;
    const active = downloads.filter((d) => d.status === "downloading").length;
    const pending = downloads.filter((d) => d.status === "pending").length;

    document.getElementById("stats").innerHTML = `
      ${stat("Creators", creators.length)}
      ${stat("Active", active, "var(--accent)")}
      ${stat("Pending", pending, "var(--warning)")}
      ${stat("Completed", done, "var(--success)")}
    `;

    const recent = downloads.slice(0, 20);
    const recentEl = document.getElementById("recent-dl");
    if (!recent.length) {
      recentEl.innerHTML = `<div class="empty"><p>No downloads yet.</p></div>`;
    } else {
      recentEl.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Post</th><th>Status</th><th>Added</th></tr></thead>
        <tbody>${recent.map((d) => `
          <tr>
            <td class="truncate" style="max-width:340px">${esc(d.post_title || d.post_id)}</td>
            <td><span class="badge badge-${d.status}">${d.status}</span></td>
            <td class="text-dim text-sm">${fmtDate(d.added_at)}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`;
    }
  } catch (e) {
    container.innerHTML = `<div class="empty"><p class="text-error">${e.message}</p></div>`;
  }
}

export function cleanup() {}

function stat(label, value, color = "var(--text)") {
  return `<div class="stat-card">
    <div class="label">${label}</div>
    <div class="value" style="color:${color}">${value}</div>
  </div>`;
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}
