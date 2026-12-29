# Vido

[Live demo](https://vido.yuxino.cn) · [English](README.md) · [简体中文](README_ZH.md)

Vido 2 is a TypeScript video player for websites, with **no framework or runtime dependencies**. Playback, volume, seeking, speed and caption controls sit below the picture and use the browser's native video APIs. The progress bar starts with a plain dot; you can replace it with an image of your own.

## Try Vido 2.2.3

Download `vido-2.2.3.zip` or `vido-2.2.3.tgz` from [GitHub Releases](https://github.com/yuxino/Vido/releases). Both contain the built player and an offline demo, with no development tools or editor. GitHub’s automatic **Source code** archives are snapshots of the entire repository.

Double-click `demo/index.html` in either extracted package for playback and time previews. For thumbnails and the regression page, serve the folder containing `demo/` and `dist/` over local HTTP.

```bash
python3 -m http.server 4321 --bind 127.0.0.1
```

Open the [local demo](http://127.0.0.1:4321/demo/index.html) or the [browser regression page](http://127.0.0.1:4321/tests/regression.html).

Play the silent sample and choose English or 中文 under Captions. The [demo script](demo/demo.js) builds two WebVTT tracks in memory so you can test switching languages without a server. If your site limits `media-src` to `'self'`, supply same-origin `.vtt` URLs in `tracks` instead of the demo’s `blob:` URLs.

## Add a player

This example runs from an HTML file next to `dist/` on the local server. The native video also works before JavaScript loads.

```html
<link rel="stylesheet" href="dist/vido.css">
<div id="player">
  <video controls playsinline preload="metadata" poster="docs/media/vido-motion.jpg">
    <source src="docs/media/vido-motion.mp4" type="video/mp4">
  </video>
</div>
<script type="module">
  import Vido from './dist/vido.js';
  const player = new Vido({
    el: '#player',
    lang: 'en',
    preview: { src: 'docs/media/vido-frames.jpg', frames: 15, columns: 4 }
  });
</script>
```

The constructor also accepts an empty container with `src`, or an explicit `video` element. Existing `<source>` and `<track>` elements stay intact. For a plain script, load `dist/vido.min.js` and use `new vido(...)` or `new Vido(...)`.

**Using a bundler?** The npm registry name `vido` belongs to another project. Point your package manager to the local tarball from GitHub Releases. For example, place it beside your app’s `package.json` and add `"vido": "file:./vido-2.2.3.tgz"` to `dependencies`. Once installed, import the player and stylesheet together.

```ts
import Vido from 'vido';
import 'vido/style.css';

const player = new Vido({ el: wrapper, video, lang: 'en' });
player.setTheme({ avatar: '/my-avatar.svg', accent: '#555', motion: false });
player.setSource('/another-movie.mp4', '/another-poster.webp');
// Standard native video methods and events remain available.
await player.video.play();
// Framework cleanup: remove listeners/UI and restore native video controls.
player.destroy();
```

Imports are safe during server rendering. Construct the player after mounting and call `destroy()` when unmounting. There is no iframe or Vue runtime to manage. A supplied video returns to its original DOM position with its current source and playback position. Vido removes any video it created. Handle rejection when calling `player.video.play()` yourself.

Use `player.setLanguage('zh')` or `player.setLanguage('en')` to switch the controls in place. Playback, the selected caption track and custom `labels` stay intact.

## Make it yours

| Option | Default | Meaning |
| --- | --- | --- |
| `el` | Required | A container element or CSS selector |
| `video` | First video inside `el` | A native video to enhance; otherwise Vido creates one |
| `src`, `poster` | Existing video values | Media and poster URLs |
| `preview` | Time only | Optional thumbnail sprite `{ src: string, frames: number, columns: number }` |
| `lang` | `'zh'` | `'zh'` or `'en'`; `labels` overrides individual strings |
| `avatar` | Plain dot | An image URL or `false`; SVG, raster and image blob URLs work |
| `accent` | Neutral charcoal | A CSS color for progress and focus |
| `colors` | `false` | 2–6 concrete CSS colors for a thicker, segmented progress bar; `false` restores the single accent |
| `motion` | `true` | Gentle avatar movement during playback; reduced-motion settings take priority |
| `autoplay`, `muted`, `loop` | Existing video values | Native playback settings; requested autoplay always starts muted |
| `playsinline` | `true` | Inline playback on supported mobile browsers |
| `tracks` | None added | WebVTT subtitle tracks: `{src, srclang, label, default?}` |
| `w`, `h` | Responsive | Legacy width and video-surface height, as CSS lengths or pixel numbers |

`setTheme()` updates only the fields you supply. Pass `avatar: false` to return to the dot. Avatars load through an SVG `<image>` URL; custom markup is never inserted into the page. An upload UI can create an image blob URL and pass it to `setTheme`; your app owns that URL and should revoke it when no longer used. Nothing is uploaded by Vido. The library does not store preferences or track viewers.

For a soft four-color progress bar, pass the same option to the constructor or `setTheme()`:

```ts
player.setTheme({ colors: ['#aaa0e8', '#efb4c5', '#f0d6a3', '#b9cbef'] });
player.setTheme({ colors: false }); // Back to the single accent.
```

Only the progress rail changes: slightly thicker, with small separators between colors. Controls stay neutral. Each palette must contain 2–6 valid color values supported by the browser; an invalid palette leaves the current theme intact. CSS variables and global keywords are not accepted as palette colors. Motion and system reduced-motion behavior are unchanged.

Subtitles appear in a native select only when caption/subtitle tracks exist. Cross-origin VTT needs appropriate CORS headers and the video's `crossorigin` attribute. Picture-in-picture and fullscreen buttons appear when their APIs are available; actual use also depends on browser permissions. On iPhone, fullscreen can use the native video player. Device buttons control volume where mobile browsers restrict it.

## Subtitles when changing sources

When switching quality, omit `tracks` or use `player.src = url` to keep the subtitles. For a different video, replace or clear the tracks Vido added. Tracks supplied by the page stay in place. If page captions are showing or the viewer chose Off, a new default track stays available in the menu without turning itself on.

```ts
player.setSource('/b.mp4', {
  tracks: [{ src: '/b.en.vtt', srclang: 'en', label: 'English' }]
});
player.setSource('/c.mp4', { tracks: [] });
```

The options object has been available since 2.2.0 and also accepts `poster` and `preview`. Omitted artwork is cleared even when subtitles are kept. Existing `setSource(src, poster?, preview?)` calls still work.

## Timeline previews

Hover over the timeline to check a time without interrupting playback. Click or tap to seek. Drag with a mouse or finger to preview, then release to seek once. Escape or a cancelled gesture discards the preview. Seeking and previews require a finite, positive duration.

For thumbnails, supply a single sprite in `preview` at construction or when changing sources. Both `setSource(url)` and `player.src = url` clear the previous poster and sprite.

```ts
player.setSource('/clip.mp4', undefined, {
  src: '/clip-frames.webp', frames: 10, columns: 4
});
```

Each frame represents an equal slice of the duration. For a 60-second clip, this example uses one frame every six seconds. Arrange equal-sized cells left to right, then top to bottom. The last two cells of the third row are empty.

Vido requests the sprite once, on first use. If it’s missing or fails to load, the time still appears. Vido never extracts frames from your video or uploads it.

## Controls

Controls adapt to the width of the embed, even in a narrow column on a wide page. Tab moves between native buttons, ranges and selects. Shortcuts elsewhere on the page are untouched.

- **Timeline** — After dragging or tabbing to the timeline, use Space/K to play or pause, M to toggle mute and F to toggle fullscreen. Shift+Left/Right previews in one-second steps. Enter seeks to the preview, Escape cancels. Unmodified arrows and Home/End keep their native slider behavior.
- **Mute button** — Up/Down adjusts volume by five percentage points where the browser allows it. While muted, Down preserves the previous volume and Up unmutes at 5%.
- **Player surface** — Space/K toggles playback, Left/Right seeks five seconds, M toggles mute and F opens fullscreen. K, M, F and Left/Right also work after clicking a toolbar button. Space activates the focused button. The volume slider and menus keep their own keys.

Speeds: 0.5×, 0.75×, 1×, 1.25×, 1.5×, 2×. Loading and media errors are visible; failed media can be retried. There is no HLS/DASH engine, playlist, account system, analytics or autoplay-with-sound workaround. Browser codec support and server byte-range support still matter.

Stable `data-vido-control` selectors: `player`, `play`, `seek`, `mute`, `volume`, `speed`, `captions`, `pip`, `fullscreen`, `retry`. Seek ranges from 0 to 1000 as a fraction of duration. Volume ranges from 0 to 1. Status uses `data-vido-role="status"`; root `data-vido-state` reflects native paused/playing state.

## Checks and migration

**Source checkout only.** Use Node 22.13+ and pnpm 12.31.0 at the repository root. Run `pnpm install --frozen-lockfile --strict-peer-dependencies`, then `pnpm test`. `pnpm run build` generates ESM, CommonJS, browser globals and TypeScript declarations, checks types and enforces the 15 KiB gzip budget for the browser runtime.

After the build, `python3 scripts/package-player.py <new-directory>` creates the ZIP, TGZ and `SHA256SUMS` locally.

The regression page checks DOM behavior. Use the demo to test decoding and fullscreen on target devices. Audio checks require a separate clip with sound.

See [the 1.x → 2.0 migration notes](docs/migration-v2.md). Vue model methods and old `.v-*` CSS internals are intentionally gone.

## Demo media and license

The demo includes *The evening train* (《晚班列车》), an original silent animation used with permission. It loads the video (`vido-motion.mp4`), poster (`vido-motion.jpg`) and preview sprite (`vido-frames.jpg`, 15 frames in 4 columns) from the local `docs/media/` folder.

Vido code is [MIT licensed](LICENSE). Only the legacy GitHub Pages demo still loads Vue 1.0.26. See the [progress marker notes](docs/brand-artwork.md).

## Progress marker

The demo starts with a dot. To try a play icon, add `avatar: 'avatars/play.svg'` to the example above. You can also use your own image URL. The retired bundled marker falls back to the dot.

## Legacy GitHub Pages demo

The [legacy demo](https://yuxino.github.io/Vido/) is preserved in `docs/` and published from `main`. It remains separate from the current [Vido 2 website](https://vido.yuxino.cn).
