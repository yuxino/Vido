/*! Vido 2.2.3 | MIT License */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/vido.ts
var vido_exports = {};
__export(vido_exports, {
  Vido: () => Vido,
  default: () => vido_default
});
module.exports = __toCommonJS(vido_exports);
var strings = {
  en: { player: "Vido video player", play: "Play", pause: "Pause", seek: "Playback position", seekHint: "Shift + Left or Right to preview by one second, Enter to seek, Escape to cancel.", preview: "Preview", mute: "Mute", unmute: "Unmute", volume: "Volume", fullscreen: "Fullscreen", exitFullscreen: "Exit fullscreen", speed: "Playback speed", captions: "Captions", off: "Off", pip: "Picture in picture", exitPip: "Exit picture in picture", error: "This video could not load. Check the address or connection.", playDenied: "Playback could not start. Press play to try again.", unavailable: "This action is unavailable in your browser.", loading: "Loading video\u2026", retry: "Retry", live: "Live" },
  zh: { player: "Vido \u89C6\u9891\u64AD\u653E\u5668", play: "\u64AD\u653E", pause: "\u6682\u505C", seek: "\u64AD\u653E\u8FDB\u5EA6", seekHint: "\u6309 Shift \u52A0\u5DE6\u53F3\u952E\u9010\u79D2\u9884\u89C8\uFF0C\u56DE\u8F66\u8DF3\u8F6C\uFF0CEsc \u53D6\u6D88\u3002", preview: "\u9884\u89C8", mute: "\u9759\u97F3", unmute: "\u53D6\u6D88\u9759\u97F3", volume: "\u97F3\u91CF", fullscreen: "\u5168\u5C4F", exitFullscreen: "\u9000\u51FA\u5168\u5C4F", speed: "\u64AD\u653E\u901F\u5EA6", captions: "\u5B57\u5E55", off: "\u5173\u95ED", pip: "\u753B\u4E2D\u753B", exitPip: "\u9000\u51FA\u753B\u4E2D\u753B", error: "\u89C6\u9891\u6CA1\u80FD\u52A0\u8F7D\uFF0C\u8BF7\u68C0\u67E5\u5730\u5740\u6216\u7F51\u7EDC\u3002", playDenied: "\u8FD8\u6CA1\u80FD\u5F00\u59CB\u64AD\u653E\uFF0C\u8BF7\u518D\u6309\u4E00\u6B21\u64AD\u653E\u3002", unavailable: "\u6B64\u6D4F\u89C8\u5668\u6682\u65F6\u65E0\u6CD5\u5B8C\u6210\u8FD9\u4E2A\u64CD\u4F5C\u3002", loading: "\u89C6\u9891\u52A0\u8F7D\u4E2D\u2026", retry: "\u91CD\u8BD5", live: "\u76F4\u64AD" }
};
var icons = {
  play: '<path d="m9 5 11 7-11 7Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M11 5 6 9H3v6h3l5 4Zm5 4 5 6m0-6-5 6"/>',
  fullscreen: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  exitFullscreen: '<path d="M3 8h5V3m8 0v5h5M8 21v-5H3m13 5v-5h5"/>',
  captions: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M10 10a2.5 2.5 0 1 0 0 4m8-4a2.5 2.5 0 1 0 0 4"/>',
  pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1"/>',
  retry: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>'
};
var isComposing = (e) => e.isComposing || e.keyCode === 229;
var activePlayers = /* @__PURE__ */ new WeakMap();
var activeVideos = /* @__PURE__ */ new WeakMap();
var floorBoundary = (value) => Math.floor(value + Number.EPSILON * value);
var formatTime = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = floorBoundary(seconds), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${h ? `${h}:` : ""}${h ? String(m).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`;
};
function imageURL(src, doc) {
  if (typeof src !== "string" || !src.trim()) return "";
  try {
    const parsed = new URL(src, doc.baseURI);
    if (["https:", "http:", "blob:"].includes(parsed.protocol) || /^data:image\/(?:svg\+xml|png|jpeg|webp|gif|avif);/i.test(src)) return parsed.href;
  } catch {
  }
  return "";
}
function markerURL(src, doc) {
  const url = imageURL(src, doc);
  if (typeof src !== "string" || !/^https?:/.test(url)) return url;
  const { hostname, pathname } = new URL(url);
  let path;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    return url;
  }
  const build = hostname === "img.yuxino.cn" && path.match(/^\/fe-build\/vido-web\/\d+\/(.+)$/);
  if (build) {
    if (build[1] === "vido-portrait-chibi.webp" || build[1] === "media/vido-avatar.png") return "";
    if (!/^media\/[^/]+$/.test(build[1])) return url;
  }
  const hosted = hostname === "vido.yuxino.cn" || hostname === "yuxino.github.io" && path.startsWith("/vido/") || hostname === "raw.githubusercontent.com" && path.startsWith("/yuxino/vido/");
  if (!build && !hosted && /^(?:https?:|[/\\]{2})/i.test(src.trim())) return url;
  if (path.endsWith("/docs/vido-avatar.png")) return "";
  const name = build ? build[1].slice("media/".length) : path.match(/\/avatars\/([^/]+)$/)?.[1];
  if (!name || name.length !== 15 || !name.endsWith("-happy.png")) return url;
  let key = 0;
  for (const c of name) key = Math.imul(key, 31) + c.charCodeAt(0) | 0;
  return key === 1115171919 ? "" : url;
}
var Vido = class {
  constructor(options) {
    this.cleanup = [];
    this.speedOptions = [];
    this.addedTracks = [];
    this.destroyed = false;
    this.playRequest = 0;
    this.pendingPlay = false;
    this.generation = 0;
    this.statusKey = "";
    if (!options?.el) throw new Error("vido: el is required");
    const target = typeof options.el === "string" ? typeof document !== "undefined" ? document.querySelector(options.el) : null : options.el;
    if (!target || target.nodeType !== 1) throw new Error("vido: target element not found");
    if (activePlayers.has(target)) throw new Error("vido: target already has a player; destroy it before mounting again");
    if (target.tagName === "VIDEO") throw new Error("vido: el must be a container; pass the video with the video option");
    this.el = target;
    this.doc = target.ownerDocument;
    this.overrides = { ...options.labels };
    this.labels = { ...strings[options.lang ?? "zh"], ...this.overrides };
    const existing = options.video ?? target.querySelector("video");
    if (existing && existing.tagName !== "VIDEO") throw new Error("vido: video must be an HTMLVideoElement");
    if (existing && activeVideos.has(existing)) throw new Error("vido: video already has a player; destroy it before mounting again");
    this.video = existing ?? this.doc.createElement("video");
    this.supplied = !!existing;
    this.originalVideoClass = this.video.className;
    this.originalRootAttributes = ["class", "style", "role", "tabindex", "aria-label", "data-vido-control", "data-vido-state", "data-vido-motion"].map((name) => [name, target.getAttribute(name)]);
    if (existing?.parentNode) {
      this.placeholder = this.doc.createComment("vido video position");
      existing.before(this.placeholder);
    }
    target.classList.add("vido");
    target.setAttribute("role", "group");
    target.setAttribute("aria-label", this.labels.player);
    target.setAttribute("data-vido-control", "player");
    target.tabIndex = 0;
    if (options.w !== void 0) target.style.width = typeof options.w === "number" ? `${options.w}px` : options.w;
    this.shell = this.node("div", "vido-shell");
    this.surface = this.node("div", "vido-surface");
    if (options.h !== void 0) this.surface.style.height = typeof options.h === "number" ? `${options.h}px` : options.h;
    this.video.classList.add("vido-video");
    this.video.controls = false;
    if (!this.video.hasAttribute("preload")) this.video.preload = "metadata";
    this.video.playsInline = options.playsinline !== false;
    if (options.muted !== void 0) this.video.muted = this.video.defaultMuted = options.muted;
    if (options.loop !== void 0) this.video.loop = options.loop;
    if (options.poster !== void 0) this.video.poster = options.poster;
    if (options.src !== void 0) this.video.src = options.src;
    if (options.autoplay !== void 0) this.video.autoplay = options.autoplay;
    if (this.video.autoplay) this.video.muted = this.video.defaultMuted = true;
    this.surface.append(this.video);
    this.shell.append(this.surface);
    const controls = this.node("div", "vido-controls");
    const progress = this.node("div", "vido-progress");
    progress.append(this.node("div", "vido-track"), this.node("div", "vido-buffer"), this.node("div", "vido-progress-fill"));
    this.seek = this.range("seek", this.labels.seek, "1000", "1");
    this.seek.classList.add("vido-seek");
    this.seek.disabled = true;
    const svgNS = "http://www.w3.org/2000/svg";
    this.marker = this.doc.createElementNS(svgNS, "svg");
    this.marker.setAttribute("class", "vido-companion");
    this.marker.setAttribute("viewBox", "0 0 40 40");
    this.marker.setAttribute("aria-hidden", "true");
    this.marker.setAttribute("focusable", "false");
    this.markerImage = this.doc.createElementNS(svgNS, "image");
    for (const key of ["width", "height"]) this.markerImage.setAttribute(key, "40");
    this.markerImage.setAttribute("preserveAspectRatio", "xMidYMid meet");
    this.marker.append(this.markerImage);
    progress.append(this.marker, this.seek);
    controls.append(progress);
    this.timeline = new Timeline(this.el, this.video, this.seek, this.surface, this.labels, options.preview, this.on.bind(this), () => this.syncProgress());
    const row = this.node("div", "vido-toolbar");
    this.playButton = this.button("play", this.labels.play, "play");
    this.muteButton = this.button("mute", this.labels.mute, "volume");
    this.volume = this.range("volume", this.labels.volume, "1", "0.01");
    this.volume.classList.add("vido-volume");
    const time = this.node("span", "vido-time");
    this.elapsed = this.node("span");
    this.total = this.node("span");
    const separator = this.node("span", "vido-divider");
    separator.textContent = " / ";
    time.append(this.elapsed, separator, this.total);
    const speedControl = this.node("div", "vido-speed");
    this.speed = this.node("button", "vido-button vido-speed-trigger");
    this.speed.type = "button";
    this.speed.dataset.vidoControl = "speed";
    this.speed.setAttribute("aria-haspopup", "menu");
    this.speed.setAttribute("aria-expanded", "false");
    this.speedMenu = this.node("div", "vido-speed-menu");
    this.speedMenu.setAttribute("role", "menu");
    this.speedMenu.setAttribute("aria-label", this.labels.speed);
    this.speedMenu.hidden = true;
    const speedHeading = this.node("div", "vido-speed-heading");
    speedHeading.textContent = this.labels.speed;
    speedHeading.setAttribute("role", "presentation");
    this.speedMenu.append(speedHeading);
    for (const rate of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
      const option = this.node("button", "vido-speed-option");
      option.type = "button";
      option.value = String(rate);
      option.textContent = `${rate}\xD7`;
      option.setAttribute("role", "menuitemradio");
      option.tabIndex = -1;
      this.speedOptions.push(option);
      this.speedMenu.append(option);
    }
    speedControl.append(this.speed, this.speedMenu);
    this.captions = this.select("captions", this.labels.captions);
    this.captions.classList.add("vido-captions");
    const captionControl = this.node("div", "vido-caption-control");
    this.icon(captionControl, "captions");
    captionControl.append(this.captions);
    this.fullButton = this.button("fullscreen", this.labels.fullscreen, "fullscreen");
    this.pipButton = this.button("pip", this.labels.pip, "pip");
    this.pipButton.hidden = !this.doc.pictureInPictureEnabled || typeof this.video.requestPictureInPicture !== "function" || this.video.disablePictureInPicture;
    this.fullButton.hidden = !(target.requestFullscreen || target.webkitRequestFullscreen || this.video.webkitEnterFullscreen);
    row.append(this.playButton, this.muteButton, this.volume, time, speedControl, captionControl, this.pipButton, this.fullButton);
    controls.append(row);
    this.status = this.node("div", "vido-status");
    this.status.setAttribute("data-vido-role", "status");
    this.status.setAttribute("role", "status");
    this.status.setAttribute("aria-live", "polite");
    this.statusText = this.node("span");
    this.retry = this.button("retry", this.labels.retry, "retry");
    this.retry.append(this.doc.createTextNode(this.labels.retry));
    this.status.append(this.statusText, this.retry);
    this.surface.append(this.status);
    this.shell.append(controls);
    target.append(this.shell);
    this.replaceTracks(options.tracks ?? []);
    this.bindEvents();
    this.setTheme(options);
    this.sync();
    this.syncCaptions();
    this.message(this.video.error ? "error" : "");
    activePlayers.set(target, this);
    activeVideos.set(this.video, this);
  }
  get src() {
    return this.video.getAttribute("src") ?? this.video.currentSrc;
  }
  set src(value) {
    this.setSource(value);
  }
  /** Switch the interface without reloading the media or changing text tracks. */
  setLanguage(lang) {
    if (this.destroyed) return;
    const labels = Object.assign(this.labels, strings[lang], this.overrides);
    this.el.setAttribute("aria-label", labels.player);
    this.seek.setAttribute("aria-label", labels.seek);
    this.seek.setAttribute("aria-description", labels.seekHint);
    this.volume.setAttribute("aria-label", labels.volume);
    this.label(this.captions, labels.captions);
    this.captions.options[0].textContent = labels.off;
    this.speedMenu.setAttribute("aria-label", labels.speed);
    this.speedMenu.firstElementChild.textContent = labels.speed;
    this.label(this.retry, labels.retry);
    this.retry.lastChild.textContent = labels.retry;
    this.message(this.statusKey);
    this.sync();
  }
  setSource(src, source, sprite) {
    if (this.destroyed) return;
    const { poster, preview, tracks } = source && typeof source === "object" ? source : { poster: source, preview: sprite };
    this.generation++;
    this.playRequest++;
    this.pendingPlay = false;
    this.timeline.reset(preview);
    this.setSpeedMenu(false, this.speedMenu.contains(this.doc.activeElement));
    if (this.doc.activeElement === this.seek || this.doc.activeElement === this.retry) this.playButton.focus({ preventScroll: true });
    this.video.pause();
    this.video.removeAttribute("src");
    const updateTracks = Array.isArray(tracks);
    if (updateTracks) this.replaceTracks(tracks);
    if (src) this.video.src = src;
    if (poster) this.video.poster = poster;
    else this.video.removeAttribute("poster");
    this.message("");
    this.video.load();
    if (updateTracks) this.syncCaptions();
    this.sync();
  }
  setTheme(theme) {
    if (this.destroyed) return;
    if (theme.accent !== void 0) {
      const test = this.doc.createElement("span");
      test.style.color = theme.accent;
      if (test.style.color) this.el.style.setProperty("--vido-accent", theme.accent);
    }
    if (theme.colors === false) {
      this.el.classList.remove("vido-multicolor");
      this.el.style.removeProperty("--vido-palette");
    } else if (Array.isArray(theme.colors) && theme.colors.length >= 2 && theme.colors.length <= 6) {
      const probe = this.doc.createElement("span");
      const colors = theme.colors.map((color) => {
        if (typeof color !== "string" || /^(inherit|initial|unset|revert|revert-layer)$/i.test(color.trim()) || /(?:var|env)\(/i.test(color)) return "";
        probe.style.color = "";
        probe.style.color = color;
        return probe.style.color;
      });
      if (colors.every(Boolean)) {
        const stops = colors.map((color, index) => {
          const start = index * 100 / colors.length, end = (index + 1) * 100 / colors.length;
          const from = index === 0 ? "0%" : `calc(${start}% + 1px)`;
          const to = index === colors.length - 1 ? "100%" : `calc(${end}% - 1px)`;
          return `${color} ${from}, ${color} ${to}` + (index === colors.length - 1 ? "" : `, #fff ${to}, #fff calc(${end}% + 1px)`);
        });
        this.el.style.setProperty("--vido-palette", `linear-gradient(90deg, ${stops.join(", ")})`);
        this.el.classList.add("vido-multicolor");
      }
    }
    if (theme.motion !== void 0) this.el.dataset.vidoMotion = String(theme.motion);
    if (theme.avatar !== void 0) {
      const url = markerURL(theme.avatar, this.doc);
      if (url) this.markerImage.setAttribute("href", url);
      else this.markerImage.removeAttribute("href");
      this.marker.style.display = url ? "" : "none";
      this.el.classList.toggle("vido-has-avatar", !!url);
    }
    if (!this.markerImage.getAttribute("href")) this.marker.style.display = "none";
  }
  destroy() {
    if (this.destroyed) return;
    const wasPending = this.pendingPlay;
    this.destroyed = true;
    this.generation++;
    this.playRequest++;
    this.pendingPlay = false;
    const hadFocus = this.shell.contains(this.doc.activeElement);
    this.timeline.reset();
    this.menuObserver?.disconnect();
    this.cleanup.splice(0).forEach((remove) => remove());
    this.exitPresentation();
    this.captionChoice = void 0;
    this.replaceTracks([]);
    if (wasPending || !this.supplied) this.video.pause();
    if (this.supplied) {
      this.video.controls = true;
      this.video.className = this.originalVideoClass;
      if (this.placeholder?.parentNode) this.placeholder.replaceWith(this.video);
      else this.el.insertBefore(this.video, this.shell);
    }
    this.shell.remove();
    if (hadFocus) (this.supplied ? this.video : this.el).focus({ preventScroll: true });
    for (const [name, value] of this.originalRootAttributes) {
      if (value === null) this.el.removeAttribute(name);
      else this.el.setAttribute(name, value);
    }
    activePlayers.delete(this.el);
    activeVideos.delete(this.video);
  }
  node(tag, className = "") {
    const element = this.doc.createElement(tag);
    element.className = className;
    return element;
  }
  icon(button, name) {
    if (button.dataset.vidoIcon === name) return;
    button.dataset.vidoIcon = name;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icons[name]}</svg>`;
  }
  button(name, label, icon) {
    const b = this.node("button", "vido-button");
    b.type = "button";
    b.dataset.vidoControl = name;
    b.setAttribute("aria-label", label);
    b.title = label;
    this.icon(b, icon);
    return b;
  }
  range(name, label, max, step) {
    const input = this.node("input");
    input.type = "range";
    input.min = "0";
    input.max = max;
    input.step = step;
    input.value = "0";
    input.dataset.vidoControl = name;
    input.setAttribute("aria-label", label);
    return input;
  }
  select(name, label) {
    const select = this.node("select", "vido-select");
    select.dataset.vidoControl = name;
    select.setAttribute("aria-label", label);
    select.title = label;
    return select;
  }
  option(value, label) {
    const option = this.node("option");
    option.value = value;
    option.textContent = label;
    return option;
  }
  on(target, name, callback, capture = false) {
    target.addEventListener(name, callback, capture);
    this.cleanup.push(() => target.removeEventListener(name, callback, capture));
  }
  message(key) {
    this.statusKey = key;
    this.status.dataset.vidoLoading = String(key === "loading");
    this.statusText.textContent = key ? this.labels[key] : "";
    this.status.hidden = !key;
    this.retry.hidden = key !== "error";
  }
  async play() {
    const request = ++this.playRequest, generation = this.generation;
    this.pendingPlay = true;
    this.message("");
    try {
      await this.video.play();
    } catch (error) {
      if (!this.destroyed && request === this.playRequest && generation === this.generation && error?.name !== "AbortError") this.message("playDenied");
    } finally {
      if (!this.destroyed && request === this.playRequest && generation === this.generation) {
        this.pendingPlay = false;
        this.sync();
      }
    }
  }
  toggle() {
    if (this.destroyed) return;
    if (this.pendingPlay || !this.video.paused) {
      this.playRequest++;
      this.pendingPlay = false;
      this.video.pause();
    } else if (this.video.error) {
      this.video.load();
      void this.play();
    } else void this.play();
  }
  syncProgress() {
    if (this.destroyed) return;
    const v = this.video, duration = v.duration;
    const valid = Number.isFinite(duration) && duration > 0;
    this.timeline.sync();
    const elapsed = formatTime(v.currentTime), total = duration === Infinity ? this.labels.live : formatTime(duration);
    if (this.elapsed.textContent !== elapsed) this.elapsed.textContent = elapsed;
    if (this.total.textContent !== total) {
      this.total.textContent = total;
      this.total.parentElement.classList.toggle("vido-long-time", total.length > 4);
    }
    let buffered = 0;
    if (valid) for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= v.currentTime && v.buffered.end(i) >= v.currentTime) buffered = v.buffered.end(i) / duration;
    }
    this.el.style.setProperty("--vido-buffer", `${Math.min(1, buffered) * 100}%`);
  }
  sync() {
    if (this.destroyed) return;
    this.syncProgress();
    const v = this.video;
    const paused = v.paused || v.ended;
    this.el.dataset.vidoState = paused ? "paused" : "playing";
    this.icon(this.playButton, paused ? "play" : "pause");
    this.label(this.playButton, paused ? this.labels.play : this.labels.pause);
    const muted = v.muted || v.volume === 0;
    this.icon(this.muteButton, muted ? "muted" : "volume");
    this.label(this.muteButton, muted ? this.labels.unmute : this.labels.mute);
    this.muteButton.setAttribute("aria-pressed", String(muted));
    this.volume.value = String(muted ? 0 : v.volume);
    this.volume.setAttribute("aria-valuetext", `${Math.round(Number(this.volume.value) * 100)}%`);
    this.speed.textContent = `${v.playbackRate}\xD7`;
    this.label(this.speed, `${this.labels.speed}: ${v.playbackRate}\xD7`);
    for (const option of this.speedOptions) option.setAttribute("aria-checked", String(Number(option.value) === v.playbackRate));
    const fullscreen = this.doc.fullscreenElement === this.el || this.doc.webkitFullscreenElement === this.el || v.webkitDisplayingFullscreen;
    this.icon(this.fullButton, fullscreen ? "exitFullscreen" : "fullscreen");
    this.label(this.fullButton, fullscreen ? this.labels.exitFullscreen : this.labels.fullscreen);
    this.fullButton.setAttribute("aria-pressed", String(!!fullscreen));
    this.label(this.pipButton, this.doc.pictureInPictureElement === v ? this.labels.exitPip : this.labels.pip);
    this.pipButton.setAttribute("aria-pressed", String(this.doc.pictureInPictureElement === v));
  }
  setSpeedMenu(open, restoreFocus = false) {
    if (!open && this.speedMenu.hidden) return;
    this.speedMenu.hidden = !open;
    this.speed.setAttribute("aria-expanded", String(open));
    if (open) {
      this.timeline.cancel();
      const controls = this.speed.closest(".vido-controls");
      const background = this.doc.defaultView?.getComputedStyle(controls).backgroundColor;
      if (background && background !== "rgba(0, 0, 0, 0)") this.speedMenu.style.setProperty("--vido-menu-paper", background);
      const ink = this.doc.defaultView?.getComputedStyle(this.speed).color;
      if (ink) this.speedMenu.style.setProperty("--vido-menu-ink", ink);
      this.layoutSpeedMenu();
      const Observer = this.doc.defaultView?.ResizeObserver;
      if (Observer) {
        this.menuObserver ?? (this.menuObserver = new Observer(() => this.layoutSpeedMenu()));
        this.menuObserver.observe(this.surface);
      }
      (this.speedOptions.find((option) => Number(option.value) === this.video.playbackRate) ?? this.speedOptions[0]).focus();
    } else {
      this.menuObserver?.disconnect();
      if (restoreFocus) this.speed.focus();
    }
  }
  layoutSpeedMenu() {
    if (this.destroyed || this.speedMenu.hidden) return;
    const anchor = this.speedMenu.offsetParent;
    const available = (anchor ?? this.speed).getBoundingClientRect().top - this.el.getBoundingClientRect().top - 12;
    const lift = this.captions.value === "-1" ? 0 : Math.max(0, Math.min(available - 110, 38 + this.surface.clientHeight * 0.24));
    this.speedMenu.style.bottom = `calc(100% + ${10 + lift}px)`;
    this.speedMenu.style.maxHeight = `${Math.max(40, available - lift)}px`;
  }
  label(button, label) {
    button.title = label;
    button.setAttribute("aria-label", label);
  }
  captionTracks() {
    return Array.from(this.video.textTracks).filter((t) => t.kind === "subtitles" || t.kind === "captions");
  }
  replaceTracks(tracks) {
    for (const element of this.addedTracks.splice(0)) {
      if (element.parentNode === this.video) element.remove();
    }
    if (!tracks.length) return;
    let allowDefault = this.captionChoice !== null && !this.captionTracks().some((t) => t.mode === "showing");
    for (const track of tracks) {
      const element = this.node("track");
      element.kind = "subtitles";
      element.src = track.src;
      element.srclang = track.srclang;
      element.label = track.label;
      element.default = allowDefault && !!track.default;
      if (element.default) allowDefault = false;
      this.addedTracks.push(element);
      this.video.append(element);
    }
  }
  syncCaptions() {
    const tracks = this.captionTracks();
    const visible = tracks.filter((t) => t.mode === "showing");
    if (this.captionChoice && !visible.includes(this.captionChoice)) this.captionChoice = void 0;
    if (visible.length > 1 || visible.length && this.captionChoice === null) {
      const owned = new Set(this.addedTracks.filter((el) => el.parentNode === this.video).map((el) => el.track));
      const page = visible.find((t) => !owned.has(t));
      if (page) this.captionChoice = void 0;
      const keep = page ?? (this.captionChoice === void 0 ? visible[0] : this.captionChoice);
      for (const t of visible) if (t !== keep && owned.has(t)) t.mode = "disabled";
    }
    if (!tracks.length && this.doc.activeElement === this.captions) this.playButton.focus({ preventScroll: true });
    this.captions.replaceChildren(this.option("-1", this.labels.off));
    tracks.forEach((track, index) => this.captions.add(this.option(String(index), track.label || track.language || String(index + 1))));
    this.captions.hidden = this.captions.parentElement.hidden = !tracks.length;
    this.captions.value = String(tracks.findIndex((track) => track.mode === "showing"));
    const showing = this.captions.value !== "-1";
    this.captions.parentElement.classList.toggle("vido-caption-on", showing);
    this.surface.classList.toggle("vido-subtitled", showing);
  }
  bindEvents() {
    const v = this.video;
    for (const name of ["timeupdate", "progress"]) this.on(v, name, () => this.syncProgress());
    for (const name of ["durationchange", "volumechange", "ratechange", "play", "pause", "ended", "loadedmetadata", "enterpictureinpicture", "leavepictureinpicture", "webkitbeginfullscreen", "webkitendfullscreen"]) this.on(v, name, () => this.sync());
    for (const name of ["playing", "canplay", "loadeddata"]) this.on(v, name, () => {
      if (!v.error) this.message("");
    });
    this.on(v, "play", () => {
      if (v.readyState < 3 && this.statusKey !== "error") this.message("loading");
    });
    this.on(v, "waiting", () => {
      if (!v.paused && this.statusKey !== "error") this.message("loading");
    });
    this.on(v, "pause", () => {
      if (this.statusKey !== "error") this.message("");
    });
    this.on(v, "emptied", () => {
      this.playRequest++;
      this.pendingPlay = false;
      this.message("");
      this.sync();
    });
    this.on(v, "error", () => {
      this.playRequest++;
      this.pendingPlay = false;
      this.message("error");
      this.sync();
    });
    this.on(this.playButton, "click", () => this.toggle());
    this.on(v, "click", () => this.toggle());
    this.on(this.retry, "click", () => {
      v.load();
      void this.play();
    });
    this.on(this.muteButton, "click", () => {
      if (v.muted || !v.volume) {
        if (!v.volume) v.volume = 1;
        v.muted = false;
      } else v.muted = true;
      this.sync();
    });
    const adjustVolume = () => {
      v.volume = Number(this.volume.value);
      v.muted = v.volume === 0;
      this.sync();
    };
    this.on(this.muteButton, "keydown", (event) => {
      const e = event;
      if (isComposing(e) || e.altKey || e.ctrlKey || e.metaKey || e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      if (v.muted && e.key === "ArrowDown") return;
      this.volume.value = String(Number(this.volume.value) + (e.key === "ArrowUp" ? 0.05 : -0.05));
      adjustVolume();
    });
    this.on(this.volume, "input", adjustVolume);
    this.on(this.speed, "click", () => this.setSpeedMenu(this.speedMenu.hidden));
    this.on(this.speed, "keydown", (event) => {
      const e = event;
      if (isComposing(e)) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        this.setSpeedMenu(true);
      }
    });
    for (const option of this.speedOptions) this.on(option, "click", () => {
      v.playbackRate = Number(option.value);
      this.sync();
      this.setSpeedMenu(false, true);
    });
    this.on(this.speedMenu, "keydown", (event) => {
      const e = event;
      if (isComposing(e)) return;
      const index = this.speedOptions.indexOf(this.doc.activeElement);
      let next = index;
      if (e.key === "ArrowRight") next = (index + 1) % this.speedOptions.length;
      else if (e.key === "ArrowLeft") next = (index - 1 + this.speedOptions.length) % this.speedOptions.length;
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") next = (index + 3) % this.speedOptions.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = this.speedOptions.length - 1;
      else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.setSpeedMenu(false, true);
        return;
      } else if (e.key === "Tab") {
        this.setSpeedMenu(false, true);
        return;
      } else return;
      e.preventDefault();
      this.speedOptions[next].focus();
    });
    this.on(this.doc, "pointerdown", (event) => {
      if (!this.speed.parentElement?.contains(event.target)) this.setSpeedMenu(false);
    });
    this.on(this.doc, "focusin", (event) => {
      if (!this.speed.parentElement?.contains(event.target)) this.setSpeedMenu(false);
    });
    this.on(this.captions, "change", () => {
      const tracks = this.captionTracks(), selected = tracks[Number(this.captions.value)];
      if (!selected && this.captions.value !== "-1") return this.syncCaptions();
      this.captionChoice = selected ?? null;
      for (const t of tracks) if (t !== selected && t.mode === "showing") t.mode = "disabled";
      if (selected) selected.mode = "showing";
    });
    for (const name of ["addtrack", "removetrack", "change"]) this.on(v.textTracks, name, () => this.syncCaptions());
    this.on(v, "load", (event) => {
      if (event.target.tagName === "TRACK") this.syncCaptions();
    }, true);
    this.on(this.fullButton, "click", () => {
      void this.fullscreen();
    });
    this.on(this.pipButton, "click", () => {
      void this.pictureInPicture();
    });
    for (const name of ["fullscreenchange", "webkitfullscreenchange"]) this.on(this.doc, name, () => {
      this.timeline.cancel();
      this.sync();
    });
    const buttons = [this.playButton, this.muteButton, this.speed, this.pipButton, this.fullButton];
    this.on(this.el, "keydown", (event) => {
      const e = event;
      if (e.defaultPrevented || isComposing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
      const onSeek = event.target === this.seek && this.seek.matches(":focus");
      if (!onSeek && event.target !== this.el && event.target !== v && (e.key === " " || !buttons.some((button) => button === event.target))) return;
      if (!onSeek && (e.key === "ArrowLeft" || e.key === "ArrowRight") && this.timeline.available()) {
        e.preventDefault();
        v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + (e.key === "ArrowRight" ? 5 : -5)));
        this.sync();
        return;
      }
      const key = e.key.toLowerCase();
      if (key !== " " && key !== "k" && key !== "m" && key !== "f") return;
      e.preventDefault();
      if (e.repeat) return;
      if (key === "m") this.muteButton.click();
      else if (key === "f") void this.fullscreen();
      else this.toggle();
    });
    this.on(this.markerImage, "error", () => {
      this.marker.style.display = "none";
      this.el.classList.remove("vido-has-avatar");
    });
  }
  async fullscreen() {
    const generation = this.generation, doc = this.doc, target = this.el, video = this.video;
    try {
      if (doc.fullscreenElement === target && doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitFullscreenElement === target && doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      else if (video.webkitDisplayingFullscreen && video.webkitExitFullscreen) video.webkitExitFullscreen();
      else if (target.requestFullscreen) await target.requestFullscreen();
      else if (target.webkitRequestFullscreen) await target.webkitRequestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else throw new Error("unavailable");
    } catch {
      if (!this.destroyed && generation === this.generation) this.message("unavailable");
    }
    if (this.destroyed && !activeVideos.has(this.video)) this.exitPresentation();
  }
  async pictureInPicture() {
    const generation = this.generation;
    try {
      if (this.doc.pictureInPictureElement === this.video) await this.doc.exitPictureInPicture();
      else await this.video.requestPictureInPicture();
    } catch {
      if (!this.destroyed && generation === this.generation) this.message("unavailable");
    }
    if (this.destroyed && !activeVideos.has(this.video)) this.exitPresentation();
  }
  exitPresentation() {
    const doc = this.doc, video = this.video;
    try {
      if (doc.fullscreenElement === this.el) void Promise.resolve(doc.exitFullscreen()).catch(() => {
      });
      else if (doc.webkitFullscreenElement === this.el && doc.webkitExitFullscreen) void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {
      });
      else if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen?.();
    } catch {
    }
    try {
      if (doc.pictureInPictureElement === video) void Promise.resolve(doc.exitPictureInPicture()).catch(() => {
      });
    } catch {
    }
  }
};
var vido_default = Vido;
var Timeline = class {
  constructor(root, video, seek, surface, labels, sprite, on, onCommit) {
    this.root = root;
    this.video = video;
    this.seek = seek;
    this.labels = labels;
    this.sprite = sprite;
    this.onCommit = onCommit;
    const doc = video.ownerDocument;
    this.popup = doc.createElement("div");
    this.popup.className = "vido-preview";
    this.popup.setAttribute("aria-hidden", "true");
    this.frame = doc.createElement("div");
    this.frame.className = "vido-frame";
    this.time = doc.createElement("span");
    this.popup.append(this.frame, this.time);
    const layer = doc.createElement("div");
    layer.className = "vido-preview-layer";
    layer.append(this.popup);
    surface.append(layer);
    this.tick = doc.createElement("div");
    this.tick.className = "vido-tick";
    seek.before(this.tick);
    this.popup.hidden = this.frame.hidden = this.tick.hidden = true;
    seek.setAttribute("aria-description", labels.seekHint);
    seek.setAttribute("aria-keyshortcuts", "Shift+ArrowLeft Shift+ArrowRight Enter Escape Space K M F");
    const rail = seek.parentElement;
    if (doc.defaultView?.PointerEvent) rail.classList.add("vido-pointer");
    on(rail, "pointerdown", (event) => {
      const e = event;
      if (!this.available() || e.button !== 0 || e.isPrimary === false || this.pointer !== void 0) return;
      e.preventDefault();
      seek.focus({ preventScroll: true });
      this.pointer = e.pointerId;
      seek.setPointerCapture?.(e.pointerId);
      this.move(e);
    });
    on(rail, "pointermove", (event) => {
      const e = event;
      if (this.pointer === e.pointerId || this.pending === void 0 && e.pointerType !== "touch" && !e.buttons) {
        if (this.pointer === void 0 && root.querySelector(".vido-speed-trigger[aria-expanded=true]")) return;
        this.move(e);
      }
    });
    on(rail, "pointerleave", () => {
      if (this.pending === void 0) this.cancel();
    });
    on(rail, "pointerup", (event) => {
      const e = event;
      if (this.pointer !== e.pointerId) return;
      this.move(e);
      if (this.pending !== void 0) this.commit(this.pending);
    });
    for (const name of ["pointercancel", "lostpointercapture"]) on(rail, name, (event) => {
      if (this.pointer === event.pointerId) this.cancel();
    });
    on(seek, "blur", () => this.cancel());
    if (doc.defaultView) on(doc.defaultView, "blur", () => this.cancel());
    for (const name of ["emptied", "durationchange"]) on(video, name, () => this.cancel());
    on(doc, "keydown", (event) => {
      const e = event;
      if (!isComposing(e) && e.key === "Escape" && this.pending === void 0) this.cancel();
    });
    on(seek, "keydown", (event) => {
      const e = event;
      if (isComposing(e)) return;
      if (e.key === "Escape" && !this.popup.hidden) {
        e.preventDefault();
        e.stopPropagation();
        this.cancel();
      } else if (this.pointer === void 0 && this.available() && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          const next = (this.pending ?? video.currentTime) + (e.key === "ArrowRight" ? 1 : -1);
          this.show(Math.max(0, Math.min(next, video.duration)), true);
        } else if (e.key === "Enter" && this.pending !== void 0) {
          e.preventDefault();
          this.commit(this.pending);
        }
      }
    });
    on(seek, "input", () => {
      if (this.pointer === void 0 && this.available()) this.commit(Number(seek.value) / 1e3 * video.duration);
    });
  }
  available() {
    return !this.video.error && Number.isFinite(this.video.duration) && this.video.duration > 0;
  }
  sync() {
    const v = this.video, valid = this.available();
    this.seek.disabled = !valid;
    if (!valid || this.pending !== void 0 && this.pending > v.duration) this.clear();
    const time = this.pending ?? v.currentTime;
    const ratio = valid ? Math.min(1, Math.max(0, time / v.duration)) : 0;
    this.root.style.setProperty("--vido-progress", `${ratio * 100}%`);
    this.seek.value = String(ratio * 1e3);
    const prefix = this.pending === void 0 ? "" : this.labels.preview + " ";
    this.seek.setAttribute("aria-valuetext", `${prefix}${formatTime(time)} / ${v.duration === Infinity ? this.labels.live : formatTime(v.duration)}`);
  }
  move(e) {
    if (!this.available()) return this.cancel();
    const { left, width } = this.seek.getBoundingClientRect();
    if (!width) return this.cancel();
    const ratio = Math.max(0, Math.min(1, (e.clientX - left) / width));
    this.show(ratio * this.video.duration, this.pointer !== void 0);
  }
  show(time, pending) {
    const ratio = time / this.video.duration;
    if (pending) {
      this.pending = time;
      this.sync();
    }
    this.tick.hidden = pending;
    this.tick.style.left = `${ratio * 100}%`;
    this.popup.hidden = false;
    this.popup.style.setProperty("--vido-position", String(ratio));
    const text = formatTime(time);
    if (this.time.textContent !== text) this.time.textContent = text;
    const sprite = this.sprite;
    if (!sprite) return;
    const { frames, columns } = sprite;
    if (!this.image) {
      const src = imageURL(sprite.src, this.video.ownerDocument);
      if (!src || !Number.isSafeInteger(frames) || frames < 1 || !Number.isSafeInteger(columns) || columns < 1) {
        this.sprite = void 0;
        return;
      }
      const rows = Math.ceil(frames / columns);
      const image = this.video.ownerDocument.createElement("img");
      image.alt = "";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.onload = () => {
        if (image.naturalWidth < columns || image.naturalHeight < rows) return;
        const aspect = image.naturalWidth / columns / (image.naturalHeight / rows);
        this.frame.style.aspectRatio = String(aspect);
        this.popup.style.setProperty("--vido-aspect", String(aspect));
        this.frame.hidden = false;
        this.popup.classList.add("vido-thumbnail");
      };
      image.style.width = `${columns * 100}%`;
      image.style.height = `${rows * 100}%`;
      this.frame.append(image);
      this.image = image;
      image.src = src;
    }
    const index = Math.min(frames - 1, floorBoundary(ratio * frames));
    this.image.style.left = `-${index % columns * 100}%`;
    this.image.style.top = `-${Math.floor(index / columns) * 100}%`;
  }
  commit(time) {
    this.clear();
    if (this.available()) this.video.currentTime = time;
    this.onCommit();
  }
  clear() {
    const id = this.pointer;
    this.pointer = this.pending = void 0;
    if (id !== void 0 && this.seek.hasPointerCapture?.(id)) this.seek.releasePointerCapture(id);
    this.popup.hidden = this.tick.hidden = true;
  }
  cancel() {
    if (this.popup.hidden && this.pointer === void 0) return;
    this.clear();
    this.sync();
  }
  reset(sprite) {
    this.cancel();
    if (this.image) {
      this.image.onload = null;
      this.image.removeAttribute("src");
      this.image.remove();
      this.image = void 0;
    }
    this.sprite = sprite;
    this.popup.classList.remove("vido-thumbnail");
    this.frame.hidden = true;
    this.time.textContent = "";
  }
};
