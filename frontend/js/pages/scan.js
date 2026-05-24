import { api } from "../api.js";
import { onEvent, offEvent } from "../ws.js";
import { toast } from "../toast.js";

let _unsubs = [];
let _selectedCreator = null;

export async function render(container) {
  container.innerHTML = `
    <div class="card">
      <div class="card-header"><span class="card-title">Scan Creator</span></div>
      <div class="form-group">
        <label>Select creator</label>
        <select id="scan-creator-sel"><option value="">— choose —</option></select>
      </div>
      <div class="flex gap-8">
        <button class="btn btn-primary" id="scan-btn">Start Scan</button>
        <button class="btn btn-danger" id="stop-btn" disabled>Stop</button>
        <span id="scan-status" class="text-dim" style="align-self:center;font-size:12px"></span>
      </div>
      <div class="log-box mt-12" id="scan-log" style="height:120px"></div>
    </div>

    <div class="card" id="results-card" style="display:none">
      <div class="card-header">
        <span class="card-title">Scan Results</span>
        <div class="flex gap-8">
          <button class="btn btn-sm" id="sel-all">Select All</button>
          <button class="btn btn-sm" id="sel-none">None</button>
          <button class="btn btn-primary btn-sm" id="enqueue-btn">Add to Queue</button>
        </div>
      </div>
      <div class="check-list" id="post-list"></div>
    </div>`;

  // Populate creator dropdown
  try {
    const creators = await api.listCreators();
    const sel = document.getElementById("scan-creator-sel");
    creators.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.display_name || c.creator_id} (${c.platform})`;
      sel.appendChild(opt);
    });
    sel.onchange = () => {
      _selectedCreator = sel.value ? parseInt(sel.value) : null;
      if (_selectedCreator) loadPosts(_selectedCreator);
    };
  } catch {}

  // WS listeners
  const unScanLog = onEvent("scan_log", (e) => {
    const log = document.getElementById("scan-log");
    if (!log) return;
    const prefix = e.is_error ? "⚠ " : "";
    log.textContent += `${prefix}${e.line}\n`;
    log.scrollTop = log.scrollHeight;
  });

  const unScanItem = onEvent("scan_item", (e) => {
    const log = document.getElementById("scan-log");
    if (log) {
      log.textContent += `[${e.post_id}] ${e.title} (${e.file_count} files)\n`;
      log.scrollTop = log.scrollHeight;
    }
    appendPost(e);
  });

  const unScanComplete = onEvent("scan_complete", (e) => {
    setScanning(false);
    toast(`Scan complete — ${e.total} posts found`, "success");
    const statusEl = document.getElementById("scan-status");
    if (statusEl) statusEl.textContent = `Done — ${e.total} posts`;
    if (_selectedCreator) loadPosts(_selectedCreator);
  });

  const unScanStart = onEvent("scan_start", () => {
    const log = document.getElementById("scan-log");
    if (log) log.textContent = "";
    document.getElementById("results-card").style.display = "";
    document.getElementById("post-list").innerHTML = "";
  });

  _unsubs = [unScanLog, unScanItem, unScanComplete, unScanStart];

  document.getElementById("scan-btn").onclick = async () => {
    if (!_selectedCreator) { toast("Select a creator first", "error"); return; }
    setScanning(true);
    try {
      await api.startScan(_selectedCreator);
    } catch (e) {
      setScanning(false);
      toast(e.message, "error");
    }
  };

  document.getElementById("stop-btn").onclick = async () => {
    if (!_selectedCreator) return;
    await api.stopScan(_selectedCreator);
    setScanning(false);
  };

  document.getElementById("sel-all").onclick = () => {
    document.querySelectorAll("#post-list input[type=checkbox]").forEach((cb) => cb.checked = true);
  };

  document.getElementById("sel-none").onclick = () => {
    document.querySelectorAll("#post-list input[type=checkbox]").forEach((cb) => cb.checked = false);
  };

  document.getElementById("enqueue-btn").onclick = async () => {
    const checked = [...document.querySelectorAll("#post-list input[type=checkbox]:checked")];
    if (!checked.length) { toast("Nothing selected", "error"); return; }
    const ids = checked.map((cb) => parseInt(cb.dataset.postDbId)).filter(Boolean);
    try {
      const res = await api.enqueue(ids);
      toast(`${res.queued} posts added to queue`, "success");
      checked.forEach((cb) => cb.checked = false);
    } catch (e) {
      toast(e.message, "error");
    }
  };
}

export function cleanup() {
  _unsubs.forEach((fn) => fn());
  _unsubs = [];
}

function setScanning(active) {
  const scanBtn = document.getElementById("scan-btn");
  const stopBtn = document.getElementById("stop-btn");
  const statusEl = document.getElementById("scan-status");
  if (scanBtn) scanBtn.disabled = active;
  if (stopBtn) stopBtn.disabled = !active;
  if (statusEl) statusEl.textContent = active ? "Scanning…" : "";
}

function appendPost(e) {
  const list = document.getElementById("post-list");
  if (!list) return;
  const existing = list.querySelector(`[data-post-id="${e.post_id}"]`);
  if (existing) {
    existing.querySelector(".sub").textContent = `${e.file_count} files`;
    return;
  }
  const div = document.createElement("label");
  div.className = "check-item";
  div.dataset.postId = e.post_id;
  div.innerHTML = `
    <input type="checkbox" data-post-db-id="" />
    <div class="meta">
      <div class="title">${esc(e.title || e.post_id)}</div>
      <div class="sub">${e.file_count} files</div>
    </div>`;
  list.appendChild(div);
}

async function loadPosts(creatorId) {
  const list = document.getElementById("post-list");
  const card = document.getElementById("results-card");
  if (!list) return;
  try {
    const posts = await api.getScanPosts(creatorId);
    if (!posts.length) { card.style.display = "none"; return; }
    card.style.display = "";
    list.innerHTML = posts.map((p) => `
      <label class="check-item" data-post-id="${p.post_id}">
        <input type="checkbox" data-post-db-id="${p.id}" ${p.is_locked ? "disabled" : ""} />
        <div class="meta">
          <div class="title">${esc(p.title || p.post_id)} ${p.is_locked ? '<span class="badge badge-locked">locked</span>' : ""}</div>
          <div class="sub">${p.file_count} files &nbsp;·&nbsp; ${p.date || ""}</div>
        </div>
      </label>`).join("");
  } catch {}
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
