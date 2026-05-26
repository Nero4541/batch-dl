import { initWS, onEvent } from "./ws.js";
import { api } from "./api.js";
import { toast } from "./toast.js";
import { render as renderDashboard,  cleanup as cleanupDashboard  } from "./pages/dashboard.js";
import { render as renderCreators,   cleanup as cleanupCreators   } from "./pages/creators.js";
import { render as renderScan,       cleanup as cleanupScan       } from "./pages/scan.js";
import { render as renderDownloads,  cleanup as cleanupDownloads  } from "./pages/downloads.js";
import { render as renderCrosscheck, cleanup as cleanupCrosscheck } from "./pages/crosscheck.js";
import { render as renderSettings,   cleanup as cleanupSettings   } from "./pages/settings.js";

const PAGES = {
  dashboard:  { title: "Dashboard",   render: renderDashboard,  cleanup: cleanupDashboard  },
  creators:   { title: "Creators",    render: renderCreators,   cleanup: cleanupCreators   },
  scan:       { title: "Scan",        render: renderScan,       cleanup: cleanupScan       },
  downloads:  { title: "Downloads",   render: renderDownloads,  cleanup: cleanupDownloads  },
  crosscheck: { title: "Cross-check", render: renderCrosscheck, cleanup: cleanupCrosscheck },
  settings:   { title: "Settings",    render: renderSettings,   cleanup: cleanupSettings   },
};

let currentPage = null;
let currentCleanup = null;

async function navigate(pageKey) {
  if (!PAGES[pageKey]) pageKey = "dashboard";
  if (currentPage === pageKey) return;

  // Cleanup old page
  if (currentCleanup) { try { currentCleanup(); } catch {} }

  // Update nav
  document.querySelectorAll(".nav-link").forEach((a) => {
    a.classList.toggle("active", a.dataset.page === pageKey);
  });

  // Update title
  document.getElementById("page-title").textContent = PAGES[pageKey].title;

  // Render new page
  const container = document.getElementById("page");
  container.innerHTML = `<div class="empty"><p class="text-dim">Loading…</p></div>`;

  currentPage = pageKey;
  currentCleanup = PAGES[pageKey].cleanup;

  try {
    await PAGES[pageKey].render(container);
  } catch (e) {
    container.innerHTML = `<div class="empty"><p class="text-error">${e.message}</p></div>`;
  }
}

function routeFromHash() {
  const hash = location.hash.replace("#", "") || "dashboard";
  return Object.keys(PAGES).includes(hash) ? hash : "dashboard";
}

// Init
initWS();

// Restart button in topbar
const restartBtn = document.createElement("button");
restartBtn.className = "btn btn-sm";
restartBtn.textContent = "↺ Restart Server";
restartBtn.onclick = async () => {
  restartBtn.disabled = true;
  restartBtn.textContent = "Restarting…";
  try {
    await api.restart();
  } catch (e) {
    // TypeError = connection dropped because the server process exited — expected.
    // Any other error (e.g. HTTP 500) means the restart genuinely failed.
    if (!(e instanceof TypeError)) {
      restartBtn.disabled = false;
      restartBtn.textContent = "↺ Restart Server";
      toast("Restart failed", "error");
      return;
    }
  }
  toast("Server restarting — reconnecting…", "success");
  const unsub = onEvent("*", () => {
    restartBtn.disabled = false;
    restartBtn.textContent = "↺ Restart Server";
    toast("Server back online", "success");
    unsub();
  });
};
document.getElementById("topbar-actions").appendChild(restartBtn);

window.addEventListener("hashchange", () => navigate(routeFromHash()));

document.querySelectorAll(".nav-link").forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const page = a.dataset.page;
    history.pushState(null, "", `#${page}`);
    navigate(page);
  });
});

navigate(routeFromHash());
