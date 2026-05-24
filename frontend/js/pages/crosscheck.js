import { api } from "../api.js";
import { toast } from "../toast.js";

export async function render(container) {
  container.innerHTML = `
    <div class="card">
      <div class="card-header"><span class="card-title">Cross-check Local vs Scanned</span></div>
      <p class="text-dim text-sm" style="margin-bottom:14px">
        Compares post IDs found in the creator's local download folder against scanned posts in the database.
        Folder names must start with <code>[post_id]</code> or <code>post_id_</code>.
      </p>
      <div class="form-group">
        <label>Select creator</label>
        <select id="cc-creator-sel"><option value="">— choose —</option></select>
      </div>
      <button class="btn btn-primary" id="cc-btn">Run Cross-check</button>
    </div>

    <div id="cc-results"></div>`;

  try {
    const creators = await api.listCreators();
    const sel = document.getElementById("cc-creator-sel");
    creators.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.display_name || c.creator_id} (${c.platform})`;
      sel.appendChild(opt);
    });
  } catch {}

  document.getElementById("cc-btn").onclick = async () => {
    const sel = document.getElementById("cc-creator-sel");
    const creatorId = sel.value;
    if (!creatorId) { toast("Select a creator first", "error"); return; }

    const btn = document.getElementById("cc-btn");
    btn.disabled = true;
    btn.textContent = "Checking…";

    try {
      const result = await api.crosscheck(parseInt(creatorId));
      renderResults(result);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Cross-check";
    }
  };
}

export function cleanup() {}

function renderResults(r) {
  const el = document.getElementById("cc-results");
  if (r.error) {
    el.innerHTML = `<div class="empty"><p class="text-error">${esc(r.error)}</p></div>`;
    return;
  }

  const missingHtml = r.missing.length
    ? `<div class="table-wrap"><table>
        <thead><tr><th>Post ID</th><th>Title</th><th>Date</th><th>URL</th></tr></thead>
        <tbody>${r.missing.map((p) => `
          <tr>
            <td class="text-dim text-sm">${esc(p.post_id)}</td>
            <td>${esc(p.title)}</td>
            <td class="text-dim text-sm">${p.date || "—"}</td>
            <td><a href="${esc(p.url || "")}" target="_blank" style="color:var(--accent)">${p.url ? "Open" : "—"}</a></td>
          </tr>`).join("")}
        </tbody>
      </table></div>`
    : `<div class="empty"><p class="text-success">All scanned posts are present locally.</p></div>`;

  el.innerHTML = `
    <div class="stats-grid">
      ${stat("Scanned", r.scanned_total)}
      ${stat("Local folders", r.local_total)}
      ${stat("Missing", r.missing.length, r.missing.length ? "var(--error)" : "var(--success)")}
      ${stat("Extra local", r.extra_local.length, "var(--warning)")}
    </div>

    <div class="card">
      <div class="card-header">
        <span class="card-title">Missing Posts (${r.missing.length})</span>
      </div>
      ${missingHtml}
    </div>

    ${r.extra_local.length ? `<div class="card">
      <div class="card-header"><span class="card-title">Extra Local Folders (${r.extra_local.length})</span></div>
      <p class="text-dim text-sm">Post IDs found locally but not in the scan database.</p>
      <div class="mt-12">${r.extra_local.map((id) => `<span class="badge badge-other" style="margin:2px">${esc(id)}</span>`).join("")}</div>
    </div>` : ""}`;
}

function stat(label, value, color = "var(--text)") {
  return `<div class="stat-card">
    <div class="label">${label}</div>
    <div class="value" style="color:${color}">${value}</div>
  </div>`;
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
