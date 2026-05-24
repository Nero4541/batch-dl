import { api } from "../api.js";
import { toast } from "../toast.js";

export async function render(container) {
  container.innerHTML = `<div class="card"><p class="text-dim">Loading…</p></div>`;

  let settings = {};
  try {
    settings = await api.getSettings();
  } catch (e) {
    container.innerHTML = `<div class="empty"><p class="text-error">${e.message}</p></div>`;
    return;
  }

  container.innerHTML = `
    <div class="card">
      <div class="card-header"><span class="card-title">Downloads</span></div>

      <div class="form-group">
        <label>Default download directory</label>
        <input type="text" id="s-default-dir" value="${esc(settings.default_download_dir || "")}" />
      </div>

      <div class="form-group">
        <label>Concurrent downloads</label>
        <input type="number" id="s-concurrent" min="1" max="8" value="${esc(settings.concurrent_downloads || "2")}" style="max-width:80px" />
      </div>

      <div class="form-group">
        <label>Filename template (gallery-dl format, leave blank for default)</label>
        <input type="text" id="s-template" value="${esc(settings.filename_template || "")}" placeholder="e.g. {post_id}_{title[:60]}/{num}.{extension}" />
      </div>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">Network</span></div>
      <div class="form-group">
        <label>
          <input type="checkbox" id="s-curl-cffi" ${settings.use_curl_cffi === "true" ? "checked" : ""} style="width:auto;margin-right:6px" />
          Use curl-cffi HTTP backend (helps bypass Fanbox/Fantia bot protection)
        </label>
      </div>
      <div class="form-group" style="margin-top:10px">
        <label>
          <input type="checkbox" id="s-ssl-verify" ${settings.ssl_verify !== "false" ? "checked" : ""} style="width:auto;margin-right:6px" />
          Verify SSL certificates
        </label>
        <p class="text-dim text-sm mt-12">
          <strong>Uncheck this if you get SSL errors</strong> — common on corporate networks with
          certificate inspection proxies. When unchecked, gallery-dl runs with
          <code>extractor.verify=false</code>.
        </p>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">Rate Limits (seconds between requests)</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px">
        <div class="form-group">
          <label>Fanbox</label>
          <input type="number" id="s-rate-fanbox" min="0" step="0.5" value="${esc(settings.rate_limit_fanbox || "1")}" />
        </div>
        <div class="form-group">
          <label>Fantia</label>
          <input type="number" id="s-rate-fantia" min="0" step="0.5" value="${esc(settings.rate_limit_fantia || "1")}" />
        </div>
        <div class="form-group">
          <label>Other</label>
          <input type="number" id="s-rate-other" min="0" step="0.5" value="${esc(settings.rate_limit_other || "0")}" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">Cookies</span></div>
      <p class="text-dim text-sm" style="margin-bottom:14px">
        Paste your session cookies here. Used for paid/members-only content.
        Get them from your browser's DevTools → Application → Cookies.
      </p>
      <div class="form-group">
        <label>Fanbox (FANBOXSESSID=…)</label>
        <textarea id="s-cookie-fanbox" rows="2">${esc(settings.fanbox_cookie || "")}</textarea>
      </div>
      <div class="form-group">
        <label>Fantia (paste all cookies: _session_id=…; _nsfwjsconfirmed=…)</label>
        <textarea id="s-cookie-fantia" rows="2">${esc(settings.fantia_cookie || "")}</textarea>
      </div>
      <div class="form-group">
        <label>Pixiv (PHPSESSID=…)</label>
        <textarea id="s-cookie-pixiv" rows="2">${esc(settings.pixiv_cookie || "")}</textarea>
      </div>
    </div>

    <button class="btn btn-primary" id="save-btn">Save Settings</button>`;

  document.getElementById("save-btn").onclick = async () => {
    const updates = {
      default_download_dir: document.getElementById("s-default-dir").value.trim(),
      concurrent_downloads: document.getElementById("s-concurrent").value,
      filename_template: document.getElementById("s-template").value.trim(),
      use_curl_cffi: document.getElementById("s-curl-cffi").checked ? "true" : "false",
      ssl_verify: document.getElementById("s-ssl-verify").checked ? "true" : "false",
      rate_limit_fanbox: document.getElementById("s-rate-fanbox").value,
      rate_limit_fantia: document.getElementById("s-rate-fantia").value,
      rate_limit_other: document.getElementById("s-rate-other").value,
      fanbox_cookie: document.getElementById("s-cookie-fanbox").value.trim(),
      fantia_cookie: document.getElementById("s-cookie-fantia").value.trim(),
      pixiv_cookie: document.getElementById("s-cookie-pixiv").value.trim(),
    };
    try {
      await api.updateSettings(updates);
      toast("Settings saved", "success");
    } catch (e) {
      toast(e.message, "error");
    }
  };
}

export function cleanup() {}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
