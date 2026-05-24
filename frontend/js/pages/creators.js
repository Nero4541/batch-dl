import { api } from "../api.js";
import { toast } from "../toast.js";

export async function render(container) {
  container.innerHTML = `
    <div class="card">
      <div class="card-header"><span class="card-title">Add Creator</span></div>
      <div class="form-group">
        <label>Creator URL</label>
        <div class="input-row">
          <input type="url" id="creator-url" placeholder="https://www.fanbox.cc/@username" />
          <input type="text" id="creator-name" placeholder="Display name (optional)" style="max-width:220px" />
          <button class="btn btn-primary" id="add-btn">Add</button>
        </div>
      </div>
      <div class="form-group">
        <label>Custom download directory (leave blank for default)</label>
        <input type="text" id="creator-dir" placeholder="e.g. D:/Downloads/fanbox/username" />
      </div>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">Creators</span></div>
      <div id="creators-list"></div>
    </div>`;

  await loadList();

  document.getElementById("add-btn").onclick = async () => {
    const url  = document.getElementById("creator-url").value.trim();
    const name = document.getElementById("creator-name").value.trim();
    const dir  = document.getElementById("creator-dir").value.trim();
    if (!url) return;
    try {
      await api.addCreator({ url, display_name: name, download_dir: dir });
      document.getElementById("creator-url").value = "";
      document.getElementById("creator-name").value = "";
      document.getElementById("creator-dir").value = "";
      toast("Creator added", "success");
      await loadList();
    } catch (e) {
      toast(e.message, "error");
    }
  };
}

export function cleanup() {}

async function loadList() {
  const el = document.getElementById("creators-list");
  if (!el) return;
  try {
    const creators = await api.listCreators();
    if (!creators.length) {
      el.innerHTML = `<div class="empty"><p>No creators added yet.</p></div>`;
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Platform</th><th>Posts</th><th>Last Scanned</th><th>Dir</th><th></th></tr></thead>
      <tbody>${creators.map((c) => `
        <tr data-id="${c.id}">
          <td>
            <div>${esc(c.display_name || c.creator_id)}</div>
            <div class="text-dim text-sm truncate" style="max-width:260px">${esc(c.url)}</div>
          </td>
          <td><span class="badge badge-${c.platform}">${c.platform}</span></td>
          <td>${c.post_count ?? 0}</td>
          <td class="text-dim text-sm">${c.last_scanned ? fmtDate(c.last_scanned) : "Never"}</td>
          <td class="text-dim text-sm truncate" style="max-width:180px" title="${esc(c.download_dir)}">${esc(c.download_dir)}</td>
          <td>
            <button class="btn btn-sm btn-danger del-btn" data-id="${c.id}">Remove</button>
          </td>
        </tr>`).join("")}
      </tbody>
    </table></div>`;

    el.querySelectorAll(".del-btn").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Remove this creator and all their scanned posts?")) return;
        try {
          await api.deleteCreator(btn.dataset.id);
          toast("Removed", "info");
          await loadList();
        } catch (e) {
          toast(e.message, "error");
        }
      };
    });
  } catch (e) {
    el.innerHTML = `<div class="empty"><p class="text-error">${e.message}</p></div>`;
  }
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString();
}
