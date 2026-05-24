const listeners = new Map(); // event type → Set of callbacks
let socket = null;
let reconnectTimer = null;

export function onEvent(type, cb) {
  if (!listeners.has(type)) listeners.set(type, new Set());
  listeners.get(type).add(cb);
  return () => listeners.get(type).delete(cb);
}

export function offEvent(type, cb) {
  listeners.get(type)?.delete(cb);
}

function dispatch(event) {
  const cbs = listeners.get(event.type);
  if (cbs) cbs.forEach((cb) => cb(event));
  const all = listeners.get("*");
  if (all) all.forEach((cb) => cb(event));
}

function updateStatus(state) {
  const el = document.getElementById("ws-status");
  const label = document.getElementById("ws-label");
  if (!el || !label) return;
  el.className = state;
  label.textContent = { connected: "Connected", error: "Disconnected" }[state] ?? "Connecting…";
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${proto}://${location.host}/ws`);

  socket.onopen = () => updateStatus("connected");

  socket.onmessage = (e) => {
    try {
      dispatch(JSON.parse(e.data));
    } catch {}
  };

  socket.onclose = () => {
    updateStatus("error");
    reconnectTimer = setTimeout(connect, 3000);
  };

  socket.onerror = () => socket.close();
}

export function initWS() {
  connect();
  // Heartbeat ping every 25 s to keep the connection alive
  setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN) socket.send("ping");
  }, 25000);
}
