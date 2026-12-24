const canvas = document.getElementById("renderCanvas");
const ctx = canvas.getContext("2d", { alpha: false });
const video = document.getElementById("sourceVideo");

const sampleCanvas = document.createElement("canvas");
const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

const els = {
  welcomeOverlay: document.getElementById("welcomeOverlay"),
  heroVideoBtn: document.getElementById("heroVideoBtn"),
  heroWebcamBtn: document.getElementById("heroWebcamBtn"),
  uploadBtn: document.getElementById("uploadBtn"),
  webcamBtn: document.getElementById("webcamBtn"),
  fileInput: document.getElementById("fileInput"),
  playPauseBtn: document.getElementById("playPauseBtn"),
  controlsToggleBtn: document.getElementById("controlsToggleBtn"),
  closeDrawerBtn: document.getElementById("closeDrawerBtn"),
  drawer: document.getElementById("drawer"),
  cinemaBtn: document.getElementById("cinemaBtn"),
  densitySlider: document.getElementById("densitySlider"),
  densityVal: document.getElementById("densityVal"),
  contrastSlider: document.getElementById("contrastSlider"),
  contrastVal: document.getElementById("contrastVal"),
  brightnessSlider: document.getElementById("brightnessSlider"),
  brightnessVal: document.getElementById("brightnessVal"),
  invertToggle: document.getElementById("invertToggle"),
  glowToggle: document.getElementById("glowToggle"),
  mirrorToggle: document.getElementById("mirrorToggle"),
  muteBtn: document.getElementById("muteBtn"),
  snapshotBtn: document.getElementById("snapshotBtn"),
  customWordGroup: document.getElementById("customWordGroup"),
  customWordInput: document.getElementById("customWordInput"),
  toast: document.getElementById("toast"),
};

const ASCII_RAMP = " .:-=+*#%@";
const BLOCK_RAMP = " ░▒▓█";

let sourceType = "none"; // "none" | "video" | "webcam" | "image"
let staticImage = null;
let webcamStream = null;
let currentStyle = "dots"; // "dots" | "ascii" | "blocks" | "word"
let currentColor = "bw";   // "bw" | "green" | "original"
let cinemaMode = false;
let toastTimer = null;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function stopWebcam() {
  if (webcamStream) {
    webcamStream.getTracks().forEach((t) => t.stop());
    webcamStream = null;
  }
}

function handleFile(file) {
  if (!file) return;
  stopWebcam();

  if (file.type.startsWith("video/")) {
    staticImage = null;
    sourceType = "video";
    const url = URL.createObjectURL(file);
    video.srcObject = null;
    video.src = url;
    video.muted = true;
    els.muteBtn.textContent = "Unmute";
    video.play().catch(() => {});
    els.playPauseBtn.textContent = "Pause";
    els.welcomeOverlay.classList.add("hidden");
  } else if (file.type.startsWith("image/")) {
    video.pause();
    video.removeAttribute("src");
    video.srcObject = null;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        staticImage = img;
        sourceType = "image";
        els.playPauseBtn.textContent = "Static";
        els.welcomeOverlay.classList.add("hidden");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }
}

async function startWebcam() {
  try {
    stopWebcam();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      audio: false,
    });
    webcamStream = stream;
    staticImage = null;
    sourceType = "webcam";
    video.src = "";
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    els.playPauseBtn.textContent = "Live";
    els.welcomeOverlay.classList.add("hidden");
  } catch (err) {
    alert("Could not access webcam: " + err.message);
  }
}

function getSourceDimensions() {
  if (sourceType === "image" && staticImage) {
    return { w: staticImage.width, h: staticImage.height, el: staticImage };
  }
  if ((sourceType === "video" || sourceType === "webcam") && video.videoWidth > 0) {
    return { w: video.videoWidth, h: video.videoHeight, el: video };
  }
  return null;
}

function renderFrame() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, vw, vh);

  const src = getSourceDimensions();
  if (src) {
    const cols = parseInt(els.densitySlider.value, 10);
    const contrast = parseFloat(els.contrastSlider.value);
    const brightness = parseFloat(els.brightnessSlider.value);
    const invert = els.invertToggle.checked;
    const glow = els.glowToggle.checked;
    const mirror = els.mirrorToggle.checked && sourceType === "webcam";

    const srcAspect = src.w / src.h;
    const cellAspect = currentStyle === "dots" ? 1.0 : 0.62;
    const rows = Math.max(24, Math.round((cols / srcAspect) * cellAspect));

    if (sampleCanvas.width !== cols || sampleCanvas.height !== rows) {
      sampleCanvas.width = cols;
      sampleCanvas.height = rows;
    }

    sampleCtx.save();
    if (mirror) {
      sampleCtx.translate(cols, 0);
      sampleCtx.scale(-1, 1);
    }
    sampleCtx.drawImage(src.el, 0, 0, cols, rows);
    sampleCtx.restore();

    const data = sampleCtx.getImageData(0, 0, cols, rows).data;

    // Fit cleanly inside viewport preserving aspect ratio
    const cellWFit = vw / cols;
    const cellHFit = cellWFit / cellAspect;
    const totalH = rows * cellHFit;
    const scale = totalH > vh ? vh / totalH : 1;
    const cellW = cellWFit * scale;
    const cellH = cellHFit * scale;
    const offsetX = (vw - cols * cellW) * 0.5;
    const offsetY = (vh - rows * cellH) * 0.5;

    ctx.shadowBlur = glow ? Math.max(2, cellW * 0.55) : 0;

    if (currentStyle !== "dots") {
      ctx.font = `700 ${Math.max(6, cellH * 0.94).toFixed(1)}px 'Courier New', monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    }

    const customWord = (els.customWordInput.value.trim() || "EYES") + " ";
    let wordIdx = 0;

    for (let y = 0; y < rows; y++) {
      const py = offsetY + (y + 0.5) * cellH;
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const rRaw = data[i];
        const gRaw = data[i + 1];
        const bRaw = data[i + 2];

        let lum = 0.299 * rRaw + 0.587 * gRaw + 0.114 * bRaw;
        lum = ((lum - 128) * contrast + 128) * brightness;
        lum = Math.max(0, Math.min(255, lum));
        if (invert) lum = 255 - lum;

        const norm = lum / 255;
        if (norm < 0.08) continue;

        const px = offsetX + (x + 0.5) * cellW;

        let colorStr;
        if (currentColor === "bw") {
          const g = Math.round(lum);
          colorStr = `rgb(${g},${g},${g})`;
          ctx.shadowColor = glow ? "rgba(255,255,255,0.55)" : "transparent";
        } else if (currentColor === "green") {
          const g = Math.round(lum);
          colorStr = `rgb(${Math.round(g * 0.18)},${g},${Math.round(g * 0.36)})`;
          ctx.shadowColor = glow ? "rgba(52,211,153,0.6)" : "transparent";
        } else {
          const r = Math.min(255, Math.max(0, Math.round(((rRaw - 128) * contrast + 128) * brightness)));
          const g = Math.min(255, Math.max(0, Math.round(((gRaw - 128) * contrast + 128) * brightness)));
          const b = Math.min(255, Math.max(0, Math.round(((bRaw - 128) * contrast + 128) * brightness)));
          colorStr = `rgb(${r},${g},${b})`;
          ctx.shadowColor = glow ? colorStr : "transparent";
        }

        ctx.fillStyle = colorStr;

        if (currentStyle === "dots") {
          const radius = Math.max(0.6, norm * cellW * 0.46);
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (currentStyle === "ascii") {
          const ch = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(norm * ASCII_RAMP.length))];
          ctx.fillText(ch, px, py);
        } else if (currentStyle === "blocks") {
          const ch = BLOCK_RAMP[Math.min(BLOCK_RAMP.length - 1, Math.floor(norm * BLOCK_RAMP.length))];
          ctx.fillText(ch, px, py);
        } else {
          const ch = customWord[wordIdx % customWord.length];
          wordIdx++;
          ctx.fillText(ch, px, py);
        }
      }
    }

    ctx.shadowBlur = 0;
  }

  requestAnimationFrame(renderFrame);
}

function togglePlayPause() {
  if (sourceType !== "video") return;
  if (video.paused) {
    video.play().catch(() => {});
    els.playPauseBtn.textContent = "Pause";
  } else {
    video.pause();
    els.playPauseBtn.textContent = "Play";
  }
}

function toggleCinemaMode(force) {
  cinemaMode = typeof force === "boolean" ? force : !cinemaMode;
  document.body.classList.toggle("cinema-mode", cinemaMode);
  if (cinemaMode) {
    els.drawer.classList.add("hidden");
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2800);
  } else {
    els.toast.classList.add("hidden");
  }
}

// Event Listeners
window.addEventListener("resize", resizeCanvas);

els.heroVideoBtn.addEventListener("click", () => els.fileInput.click());
els.heroWebcamBtn.addEventListener("click", startWebcam);
els.uploadBtn.addEventListener("click", () => els.fileInput.click());
els.webcamBtn.addEventListener("click", startWebcam);
els.fileInput.addEventListener("change", (e) => handleFile(e.target.files?.[0]));

els.playPauseBtn.addEventListener("click", togglePlayPause);
els.controlsToggleBtn.addEventListener("click", () => els.drawer.classList.toggle("hidden"));
els.closeDrawerBtn.addEventListener("click", () => els.drawer.classList.add("hidden"));
els.cinemaBtn.addEventListener("click", () => toggleCinemaMode());

els.muteBtn.addEventListener("click", () => {
  video.muted = !video.muted;
  els.muteBtn.textContent = video.muted ? "Unmute" : "Mute";
});

els.snapshotBtn.addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = "ascii-dot-matrix.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
});

els.densitySlider.addEventListener("input", () => {
  els.densityVal.textContent = els.densitySlider.value;
});
els.contrastSlider.addEventListener("input", () => {
  els.contrastVal.textContent = `${parseFloat(els.contrastSlider.value).toFixed(2)}x`;
});
els.brightnessSlider.addEventListener("input", () => {
  els.brightnessVal.textContent = `${parseFloat(els.brightnessSlider.value).toFixed(2)}x`;
});

document.querySelectorAll("[data-style]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-style]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentStyle = btn.dataset.style;
    els.customWordGroup.classList.toggle("hidden", currentStyle !== "word");
  });
});

document.querySelectorAll("[data-color]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-color]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentColor = btn.dataset.color;
  });
});

window.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.welcomeOverlay.classList.remove("hidden");
  els.welcomeOverlay.classList.add("drag-active");
});

window.addEventListener("dragleave", (e) => {
  if (e.relatedTarget === null) {
    els.welcomeOverlay.classList.remove("drag-active");
    if (sourceType !== "none") els.welcomeOverlay.classList.add("hidden");
  }
});

window.addEventListener("drop", (e) => {
  e.preventDefault();
  els.welcomeOverlay.classList.remove("drag-active");
  const file = e.dataTransfer?.files?.[0];
  if (file) handleFile(file);
  else if (sourceType !== "none") els.welcomeOverlay.classList.add("hidden");
});

window.addEventListener("keydown", (e) => {
  if (document.activeElement === els.customWordInput) return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePlayPause();
  } else if (e.key === "h" || e.key === "H") {
    toggleCinemaMode();
  } else if (e.key === "c" || e.key === "C") {
    els.drawer.classList.toggle("hidden");
  } else if (e.key === "Escape" && cinemaMode) {
    toggleCinemaMode(false);
  }
});

resizeCanvas();
requestAnimationFrame(renderFrame);
