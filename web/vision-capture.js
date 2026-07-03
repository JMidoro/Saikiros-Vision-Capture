const STORAGE_KEY = "saikiros.visionCapture.settings";
const AUTO_CHECK_MS = 15_000;

export const DEFAULT_SETTINGS = {
  cameraEnabled: false,
  screenEnabled: false,
  attachOnSend: true,
  autoSnapshot: false,
  autoSnapshotMinutes: 5,
  jpegQuality: 0.82,
};

export function normalizeSettings(raw = {}) {
  const input = raw && typeof raw === "object" ? raw : {};
  const minutes = Number(input.autoSnapshotMinutes);
  const quality = Number(input.jpegQuality);
  return {
    cameraEnabled: input.cameraEnabled === true,
    screenEnabled: input.screenEnabled === true,
    attachOnSend: input.attachOnSend !== false,
    autoSnapshot: input.autoSnapshot === true,
    autoSnapshotMinutes: Number.isFinite(minutes)
      ? Math.min(60, Math.max(1, Math.round(minutes)))
      : DEFAULT_SETTINGS.autoSnapshotMinutes,
    jpegQuality: Number.isFinite(quality)
      ? Math.min(0.95, Math.max(0.45, quality))
      : DEFAULT_SETTINGS.jpegQuality,
  };
}

export function shouldCaptureForManualSend(
  settings,
  sourcesActive,
) {
  return settings.attachOnSend === true && sourcesActive > 0;
}

export function autoSnapshotMessage(sourcesActive) {
  return sourcesActive > 1
    ? "Auto snapshot from my active webcam and screen-share still captures."
    : "Auto snapshot from my active vision capture source.";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function loadSettings() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function icon(name) {
  if (name === "camera") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l1.5-2h5z"/><circle cx="12" cy="13" r="3"/></svg>';
  }
  if (name === "screen") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>';
  }
  if (name === "spark") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z"/></svg>';
  }
  if (name === "bolt") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>';
  }
  if (name === "gear") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 0 1 4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 0 1 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 .9-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 0 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5.9h.1a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  }
  if (name === "x") {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>';
}

const state = {
  settings: typeof localStorage === "undefined"
    ? { ...DEFAULT_SETTINGS }
    : loadSettings(),
  cameraStream: null,
  screenStream: null,
  originalSendMessage: null,
  originalHandleKeyDown: null,
  originalFetch: null,
  bridgeReady: false,
  fetchReady: false,
  sending: false,
  autoSending: false,
  pendingVisionImages: null,
  sourceErrors: {
    camera: null,
    screen: null,
  },
  lastStatus: "",
  lastActivityAt: Date.now(),
  lastAutoSnapshotAt: 0,
};

function toast(message) {
  if (globalThis.showToast) {
    globalThis.showToast(message);
  } else {
    console.info("[saikiros-vision-capture]", message);
  }
}

function panelHtml() {
  return `<section class="saikiros-vision-capture" id="saikiros-vision-capture">
    <div class="saikiros-vision-capture__dock">
      <div class="saikiros-vision-capture__indicator" data-vision-indicator aria-label="Vision capture sources">
        <span class="saikiros-vision-capture__source-badge" data-vision-source="camera" tabindex="0" role="img" aria-label="Webcam capture off" title="Webcam capture off">
          ${icon("camera")}
          <span class="saikiros-vision-capture__tooltip" role="tooltip">
            <video data-vision-preview="camera" autoplay muted playsinline></video>
          </span>
        </span>
        <span class="saikiros-vision-capture__source-badge" data-vision-source="screen" tabindex="0" role="img" aria-label="Screen capture off" title="Screen capture off">
          ${icon("screen")}
          <span class="saikiros-vision-capture__tooltip" role="tooltip">
            <video data-vision-preview="screen" autoplay muted playsinline></video>
          </span>
        </span>
      </div>
      <div class="saikiros-vision-capture__actions">
        <button type="button" class="saikiros-vision-capture__button" data-vision-action="snapshot" title="Send one still-image snapshot now" hidden>${
    icon("spark")
  }<span>Snapshot</span></button>
        <button type="button" class="saikiros-vision-capture__icon-button" data-vision-action="settings" title="Open vision capture settings" aria-label="Open vision capture settings">${
    icon("gear")
  }</button>
      </div>
      <div class="saikiros-vision-capture__hidden-media" aria-hidden="true">
        <video data-vision-video="camera" autoplay muted playsinline></video>
        <video data-vision-video="screen" autoplay muted playsinline></video>
      </div>
    </div>

    <div class="saikiros-vision-capture__modal" data-vision-modal hidden>
      <div class="saikiros-vision-capture__dialog" role="dialog" aria-modal="true" aria-labelledby="saikiros-vision-title">
        <div class="saikiros-vision-capture__dialog-header">
          <div>
            <h2 id="saikiros-vision-title">My vision capture settings</h2>
            <p>I capture still images only, then send them as transient image parts with my next chat turn.</p>
          </div>
          <button type="button" class="saikiros-vision-capture__icon-button" data-vision-close title="Close vision capture settings" aria-label="Close vision capture settings">${
    icon("x")
  }</button>
        </div>
        <div class="saikiros-vision-capture__settings-grid">
          <button type="button" class="saikiros-vision-capture__setting" data-vision-action="camera" aria-pressed="false">
            ${icon("camera")}
            <span><strong>My webcam</strong><small>Ask for camera permission and keep a still-capture track ready.</small></span>
          </button>
          <button type="button" class="saikiros-vision-capture__setting" data-vision-action="screen" aria-pressed="false">
            ${icon("screen")}
            <span><strong>My screen capture</strong><small>Ask me to choose a screen, window, or tab for still captures.</small></span>
          </button>
          <button type="button" class="saikiros-vision-capture__setting" data-vision-action="attach" aria-pressed="false">
            ${icon("spark")}
            <span><strong>Send with messages</strong><small>Add current still images directly to each manual prompt.</small></span>
          </button>
          <button type="button" class="saikiros-vision-capture__setting" data-vision-action="auto" aria-pressed="false">
            ${icon("bolt")}
            <span><strong>Idle snapshots</strong><small>Send a transient snapshot turn after I have been idle.</small></span>
          </button>
        </div>
        <label class="saikiros-vision-capture__field">
          <span>Idle minutes</span>
          <input class="input-field llm-input" data-vision-action="minutes" type="number" min="1" max="60" value="${
    escapeHtml(state.settings.autoSnapshotMinutes)
  }">
        </label>
        <label class="saikiros-vision-capture__field">
          <span>JPEG quality <output data-vision-quality-label>${
    Math.round(state.settings.jpegQuality * 100)
  }%</output></span>
          <input data-vision-action="quality" type="range" min="45" max="95" step="1" value="${
    Math.round(state.settings.jpegQuality * 100)
  }">
        </label>
      </div>
    </div>
  </section>`;
}

function currentPanel() {
  return document.getElementById("saikiros-vision-capture");
}

function activeSourceCount() {
  return [state.cameraStream, state.screenStream].filter((stream) =>
    stream?.getVideoTracks().some((track) => track.readyState === "live")
  ).length;
}

function setStatus(message) {
  state.lastStatus = message;
}

function setModalOpen(open) {
  const panel = currentPanel();
  const modal = panel?.querySelector("[data-vision-modal]");
  if (!modal) return;
  modal.hidden = !open;
  panel.classList.toggle("has-modal", open);
  if (open) {
    modal.querySelector("[data-vision-action]")?.focus();
  }
}

function updateSourceBadge(panel, sourceName, stream, error) {
  const badge = panel.querySelector(`[data-vision-source="${sourceName}"]`);
  if (!badge) return;
  const label = sourceName === "camera" ? "Webcam" : "Screen";
  const active = !!stream;
  const failed = !active && !!error;
  badge.classList.toggle("is-active", active);
  badge.classList.toggle("is-error", failed);
  badge.classList.toggle("is-off", !active && !failed);
  const stateLabel = active
    ? `${label} capture on`
    : failed
    ? `${label} capture failed: ${error}`
    : `${label} capture off`;
  badge.setAttribute("aria-label", stateLabel);
  badge.setAttribute("title", stateLabel);
}

function updatePanel() {
  const panel = currentPanel();
  if (!panel) return;
  const sources = activeSourceCount();
  panel.classList.toggle("has-active-source", sources > 0);
  updateSourceBadge(
    panel,
    "camera",
    state.cameraStream,
    state.sourceErrors.camera,
  );
  updateSourceBadge(
    panel,
    "screen",
    state.screenStream,
    state.sourceErrors.screen,
  );
  for (
    const [name, enabled] of [
      ["camera", !!state.cameraStream],
      ["screen", !!state.screenStream],
      ["attach", state.settings.attachOnSend],
      ["auto", state.settings.autoSnapshot],
    ]
  ) {
    for (
      const control of panel.querySelectorAll(`[data-vision-action="${name}"]`)
    ) {
      control.classList.toggle("is-active", enabled);
      control.setAttribute("aria-pressed", String(enabled));
    }
  }
  for (
    const button of panel.querySelectorAll('[data-vision-action="snapshot"]')
  ) {
    button.hidden = sources === 0;
    button.disabled = sources === 0;
  }
  for (const name of ["camera", "screen"]) {
    const stream = name === "camera" ? state.cameraStream : state.screenStream;
    const video = panel.querySelector(`[data-vision-video="${name}"]`);
    if (video && video.srcObject !== stream) video.srcObject = stream;
    const preview = panel.querySelector(`[data-vision-preview="${name}"]`);
    if (preview && preview.srcObject !== stream) preview.srcObject = stream;
  }
  const minutes = panel.querySelector('[data-vision-action="minutes"]');
  if (minutes && Number(minutes.value) !== state.settings.autoSnapshotMinutes) {
    minutes.value = String(state.settings.autoSnapshotMinutes);
  }
  const quality = panel.querySelector('[data-vision-action="quality"]');
  const qualityPercent = Math.round(state.settings.jpegQuality * 100);
  if (quality && Number(quality.value) !== qualityPercent) {
    quality.value = String(qualityPercent);
  }
  const qualityLabel = panel.querySelector("[data-vision-quality-label]");
  if (qualityLabel) qualityLabel.textContent = `${qualityPercent}%`;
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("my browser does not expose camera capture here");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: "user",
    },
  });
  state.cameraStream = stream;
}

async function startScreen() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("my browser does not expose screen capture here");
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: true,
  });
  state.screenStream = stream;
  const track = stream.getVideoTracks()[0];
  track?.addEventListener("ended", () => {
    state.screenStream = null;
    state.settings.screenEnabled = false;
    state.sourceErrors.screen = null;
    saveSettings(state.settings);
    updatePanel();
    setStatus("My selected screen share ended.");
  }, { once: true });
}

function stopStream(stream) {
  for (const track of stream?.getTracks?.() ?? []) track.stop();
}

function stopCamera() {
  stopStream(state.cameraStream);
  state.cameraStream = null;
  state.sourceErrors.camera = null;
}

function stopScreen() {
  stopStream(state.screenStream);
  state.screenStream = null;
  state.sourceErrors.screen = null;
}

function stopAllCapture() {
  stopCamera();
  stopScreen();
  state.settings.cameraEnabled = false;
  state.settings.screenEnabled = false;
  saveSettings(state.settings);
  updatePanel();
}

async function toggleCamera() {
  try {
    if (state.cameraStream) {
      stopCamera();
      state.settings.cameraEnabled = false;
      setStatus("My webcam still capture is off.");
    } else {
      state.sourceErrors.camera = null;
      await startCamera();
      state.settings.cameraEnabled = true;
      setStatus(
        "My webcam still capture is active.",
      );
    }
    saveSettings(state.settings);
  } catch (error) {
    state.settings.cameraEnabled = false;
    state.sourceErrors.camera = error.message ||
      "Could not start webcam capture.";
    saveSettings(state.settings);
    toast(error.message || "I could not start webcam capture.");
  } finally {
    updatePanel();
  }
}

async function toggleScreen() {
  try {
    if (state.screenStream) {
      stopScreen();
      state.settings.screenEnabled = false;
      setStatus("My screen still capture is off.");
    } else {
      state.sourceErrors.screen = null;
      await startScreen();
      state.settings.screenEnabled = true;
      setStatus(
        "My screen still capture is active.",
      );
    }
    saveSettings(state.settings);
  } catch (error) {
    state.settings.screenEnabled = false;
    state.sourceErrors.screen = error.message ||
      "Could not start screen capture.";
    saveSettings(state.settings);
    toast(error.message || "I could not start screen capture.");
  } finally {
    updatePanel();
  }
}

function isChatBusy() {
  const input = document.getElementById("message-input");
  const send = document.getElementById("send-btn");
  return !!(input?.disabled || send?.classList.contains("stop-btn"));
}

async function videoReady(video) {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
  await new Promise((resolve) => {
    const done = () => resolve();
    video.addEventListener("loadeddata", done, { once: true });
    video.addEventListener("playing", done, { once: true });
    setTimeout(done, 1200);
  });
}

async function captureStreamFrame(stream, video, label) {
  const track = stream?.getVideoTracks?.()[0];
  if (!track || track.readyState !== "live") {
    throw new Error(`my ${label.toLowerCase()} track is not active`);
  }

  if (globalThis.ImageCapture) {
    try {
      const bitmap = await new ImageCapture(track).grabFrame();
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close?.();
      return { label, canvas };
    } catch {
      // I can fall back to the hidden video element when ImageCapture is unavailable.
    }
  }

  await videoReady(video);
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(video, 0, 0, width, height);
  return { label, canvas };
}

async function collectFrames() {
  const panel = currentPanel();
  if (!panel) throw new Error("my vision capture panel is not mounted");
  const frames = [];
  if (state.cameraStream) {
    frames.push(
      await captureStreamFrame(
        state.cameraStream,
        panel.querySelector('[data-vision-video="camera"]'),
        "Webcam still",
      ),
    );
  }
  if (state.screenStream) {
    frames.push(
      await captureStreamFrame(
        state.screenStream,
        panel.querySelector('[data-vision-video="screen"]'),
        "Screen still",
      ),
    );
  }
  if (frames.length === 0) {
    throw new Error("I do not have an active webcam or screen source yet");
  }
  return frames;
}

function frameToDataUrl(frame) {
  return frame.canvas.toDataURL("image/jpeg", state.settings.jpegQuality);
}

async function captureTransientVisionImages() {
  const frames = await collectFrames();
  return frames.map((frame) => ({
    label: frame.label,
    dataUrl: frameToDataUrl(frame),
    detail: "auto",
  }));
}

async function sendWithCapture() {
  if (state.sending || !state.originalSendMessage) return;
  state.sending = true;
  try {
    const sources = activeSourceCount();
    if (
      shouldCaptureForManualSend(
        state.settings,
        sources,
      )
    ) {
      try {
        setStatus("I am sending transient vision stills with this message...");
        state.pendingVisionImages = await captureTransientVisionImages();
      } catch (error) {
        state.pendingVisionImages = null;
        toast(error.message || "I could not capture my vision stills.");
      }
    }
    await state.originalSendMessage();
  } finally {
    state.pendingVisionImages = null;
    state.lastActivityAt = Date.now();
    setTimeout(() => {
      state.sending = false;
    }, 500);
  }
}

function keyDownWithCapture(event) {
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && window.innerWidth < 768);
  if (event.key === "Enter" && !event.shiftKey && !mobile) {
    event.preventDefault();
    sendWithCapture();
    return;
  }
  return state.originalHandleKeyDown?.(event);
}

async function sendAutoSnapshot() {
  if (state.autoSending || isChatBusy()) return;
  const input = document.getElementById("message-input");
  if (!input || activeSourceCount() === 0) return;
  state.autoSending = true;
  try {
    setStatus("I am sending an automatic transient vision snapshot...");
    state.pendingVisionImages = await captureTransientVisionImages();
    input.value = autoSnapshotMessage(activeSourceCount());
    globalThis.Psycheros?.autoResize?.(input);
    state.lastAutoSnapshotAt = Date.now();
    await state.originalSendMessage?.();
  } catch (error) {
    toast(error.message || "I could not send my automatic snapshot.");
  } finally {
    state.pendingVisionImages = null;
    state.lastActivityAt = Date.now();
    state.autoSending = false;
  }
}

function maybeAutoSnapshot() {
  if (!state.settings.autoSnapshot || activeSourceCount() === 0) return;
  const idleMs = state.settings.autoSnapshotMinutes * 60_000;
  const now = Date.now();
  if (now - state.lastActivityAt < idleMs) return;
  if (now - state.lastAutoSnapshotAt < idleMs) return;
  sendAutoSnapshot();
}

async function handlePanelClick(event) {
  if (event.target.closest("[data-vision-close]")) {
    event.preventDefault();
    setModalOpen(false);
    return;
  }
  if (event.target.matches("[data-vision-modal]")) {
    setModalOpen(false);
    return;
  }
  const action = event.target.closest("[data-vision-action]")?.dataset
    .visionAction;
  if (!action) return;
  event.preventDefault();
  if (action === "settings") {
    setModalOpen(true);
    return;
  }
  if (action === "camera") await toggleCamera();
  if (action === "screen") await toggleScreen();
  if (action === "attach") {
    state.settings.attachOnSend = !state.settings.attachOnSend;
    saveSettings(state.settings);
    updatePanel();
  }
  if (action === "auto") {
    state.settings.autoSnapshot = !state.settings.autoSnapshot;
    saveSettings(state.settings);
    updatePanel();
  }
  if (action === "snapshot") await sendAutoSnapshot();
}

function handlePanelInput(event) {
  const minutes = event.target.closest('[data-vision-action="minutes"]');
  if (minutes) {
    state.settings.autoSnapshotMinutes = normalizeSettings({
      ...state.settings,
      autoSnapshotMinutes: minutes.value,
    }).autoSnapshotMinutes;
    minutes.value = String(state.settings.autoSnapshotMinutes);
    saveSettings(state.settings);
    updatePanel();
    return;
  }

  const quality = event.target.closest('[data-vision-action="quality"]');
  if (quality) {
    state.settings.jpegQuality = normalizeSettings({
      ...state.settings,
      jpegQuality: Number(quality.value) / 100,
    }).jpegQuality;
    saveSettings(state.settings);
    updatePanel();
  }
}

function handlePanelKeyDown(event) {
  if (event.key === "Escape") {
    setModalOpen(false);
  }
}

function mountPanel() {
  const inputArea = document.querySelector(".input-area");
  if (!inputArea) return;
  let panel = currentPanel();
  if (!panel) {
    inputArea.insertAdjacentHTML("afterbegin", panelHtml());
    panel = currentPanel();
    panel.addEventListener("click", handlePanelClick);
    panel.addEventListener("input", handlePanelInput);
    panel.addEventListener("change", handlePanelInput);
    panel.addEventListener("keydown", handlePanelKeyDown);
  }
  updatePanel();
}

function isChatRequest(input, init) {
  const method = String(init?.method || "GET").toUpperCase();
  const url = typeof input === "string" ? input : input?.url;
  return method === "POST" &&
    (url === "/api/chat" || String(url || "").endsWith("/api/chat"));
}

function patchFetchForVisionImages() {
  if (state.fetchReady || typeof globalThis.fetch !== "function") return;
  state.originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init = {}) => {
    if (state.pendingVisionImages?.length && isChatRequest(input, init)) {
      try {
        const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
        init = {
          ...init,
          body: JSON.stringify({
            ...body,
            visionImages: state.pendingVisionImages,
          }),
        };
        state.pendingVisionImages = null;
      } catch (error) {
        console.warn(
          "[saikiros-vision-capture] I could not add transient vision images:",
          error,
        );
      }
    }
    return state.originalFetch(input, init);
  };
  state.fetchReady = true;
}

function bridgePsycheros() {
  if (state.bridgeReady || !globalThis.Psycheros?.sendMessage) return;
  patchFetchForVisionImages();
  state.originalSendMessage = globalThis.Psycheros.sendMessage;
  state.originalHandleKeyDown = globalThis.Psycheros.handleKeyDown;
  globalThis.Psycheros.sendMessage = sendWithCapture;
  globalThis.Psycheros.handleKeyDown = keyDownWithCapture;
  state.bridgeReady = true;
}

function trackActivity() {
  state.lastActivityAt = Date.now();
}

function startRuntime() {
  const readyTimer = setInterval(() => {
    bridgePsycheros();
    mountPanel();
    if (state.bridgeReady) clearInterval(readyTimer);
  }, 250);

  document.addEventListener("input", trackActivity, true);
  document.addEventListener("keydown", trackActivity, true);
  document.addEventListener("pointerdown", trackActivity, true);
  document.body.addEventListener("htmx:afterSwap", () => {
    mountPanel();
    if (!document.getElementById("message-input")) {
      stopAllCapture();
    }
  });
  setInterval(() => {
    if (!document.getElementById("message-input")) {
      stopAllCapture();
      return;
    }
    mountPanel();
    maybeAutoSnapshot();
  }, AUTO_CHECK_MS);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startRuntime, { once: true });
  } else {
    startRuntime();
  }
}
