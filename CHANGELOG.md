# Changelog

## 2.2.4

- Remove the SVG image URL when the progress marker returns to the plain dot. This prevents empty image requests when a marker is disabled or rejected.

## 2.2.3

- Keep Space, K, M and F available when the timeline has focus after a drag or Tab. Space toggles playback without scrolling the page. Arrow keys, Home and End keep their native slider behavior.

## 2.2.2

- Use a plain timeline by default. Retired bundled markers and old website presets fall back to the dot without an image request.
- Keep playback shortcuts available after clicking a toolbar button. Space still activates the focused button.
- Try switching English and Chinese subtitles in the offline demo.

## 2.2.1

- Preserve the previous volume when pressing Down on the mute button while muted. Unmuting no longer jumps to 100% after that keypress.
- Measure the speed menu and player after focus scrolls the browser regression page on small screens.

## 2.2.0

- Pass `{ tracks, poster, preview }` to `setSource` to replace subtitles and artwork together. Omit `tracks` to keep the current subtitles or pass `[]` to clear only the tracks Vido added. Existing positional calls still work.
- Keep the viewer’s Off choice and prevent new default subtitles from appearing alongside active page captions.

## 2.1.0

- Preview times and optional sprite frames without interrupting playback. Drag to seek on release or use Shift + Left/Right, Enter and Escape on the timeline.
- Fit controls to the embed, preserve captions and playback across language changes, and handle held shortcuts and input methods.
- Ship matching ZIP and TGZ player downloads with the local silent demo *The evening train*, TypeScript declarations, both READMEs and their artwork.

## 2.0.1

- Add a customizable multi-color progress track.
- Replace the incorrect avatar with the happy white-haired chibi from the supplied reference.
- Keep the website player plain by default; customization is opt-in.

## 2.0.0 — 2026-09-08

- Rebuild as a framework-free TypeScript player with ESM, CommonJS, browser-global and type declaration outputs. Remove Vue 1 and Grunt.
- Keep native video nodes, sources and events intact; provide lifecycle-safe `destroy()`, `setSource()` and `setTheme()`.
- Move neutral controls below the video and add a customizable SVG image progress companion, safe image URLs, motion preferences and reduced-motion support.
- Add direct playback-rate selection, optional WebVTT captions and capability-gated picture-in-picture, while retaining keyboard seeking, volume, fullscreen and error recovery.
- Add a 15 KiB gzip runtime budget, lifecycle and asynchronous regression coverage, a modern demo and bilingual migration notes.

This is a major version. Vue model methods, AMD and old `.v-*` styling internals are no longer supported.

## 1.0.2

- Restore the original demo clip used in the 1.x player.
- Update the demo title, direct-video fallback and README example; include the restored demo in the downloadable browser bundle.
- Keep the player runtime and all control, accessibility and fullscreen fixes from 1.0.1 unchanged.

## 1.0.1

- Keep the Vue 1.x constructor and returned media model compatible.
- Make playback controls keyboard accessible and use native ranges for touch, mouse, and keyboard seeking and volume changes.
- Limit the Space shortcut to the focused player. Keep controls visible on touch devices and during keyboard use.
- Track standard fullscreen events, support the standard exit method, and preserve the player's size after exiting. Show a message if fullscreen is unavailable.
- Set poster URLs as DOM attributes, disable seeking before a finite duration is available, and display media/playback errors.
- Add optional translated labels and stable control selectors. Synchronize UI when the native media volume, speed, or source changes.
- Remove the inactive next button, scope the stylesheet to the player, and respect reduced motion.
- Use a credited Big Buck Bunny trailer in the local demo; update the website to https://vido.yuxino.cn.
- Add module and browser regressions, source build CI, reproducible build banners, and retain bundled Vue license comments.

This update does not replace Vue/Grunt or add streaming engines, playlists, captions, or picture-in-picture controls.
