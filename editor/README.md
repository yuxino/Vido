# Vido Studio · independent editor experiment

A local, single-clip editor next to (not inside) the Vido player. It is an experimental entry point, not a published product or a replacement for the player.

## Run

Use Node 24 or newer and pnpm 11.29.1. Install the editor separately from the player.

```sh
# From the Vido repository root: unchanged player.
pnpm install --frozen-lockfile --strict-peer-dependencies
pnpm test

# Independently build the editor.
cd editor
pnpm install --frozen-lockfile --strict-peer-dependencies --ignore-scripts
pnpm run check
pnpm test
pnpm run build
python3 -m http.server 4322 --bind 127.0.0.1
# http://127.0.0.1:4322/dist/
```

If integrating into a real deployment, place this build on its own dedicated origin or a demonstrably isolated path. Serve the equivalent CSP as an HTTP response header before any markup, disable injected analytics/other scripts, do not register a service worker, and keep all code and media processing local. The prototype's HTML includes a restrictive CSP and external network requests are not needed. The surrounding website, host configuration and third-party injections were not audited by these local tests.

## The workflow

- Pick/drop a local video. Before preview, read the container's track declarations separately from the media library, then compare detected video/audio tracks. This first editor accepts exactly one video and at most one audio track. Explicitly rejects declared subtitles/captions, other or unknown tracks, multiple tracks, Matroska attachments/chapters, ISO media items/cover art and containers whose layout cannot be safely inspected. It never silently strips them. Descriptive metadata is intentionally not copied. Eight small sampled thumbnails help find the desired scene.
- Tap or drag the timeline to seek, drag the in/out handles (snaps to initial playhead or boundaries within 8 pixels; Shift disables snap), use the exact time fields, or use the I/O shortcuts. A malformed, crossed or out-of-range field disables export/preview immediately, removes any old result and remains marked until both fields are valid. The Reset/drag controls replace the draft with a valid selection; a new file resets it.
- Play the selected interval with optional looping. Editable bounds derive from the actual packet timeline shared by the video and optional audio, not the longest track or overall container duration. A longer tail is explicitly noted, while a normal small packet-duration difference does not make the source unusable. Native time/frame callbacks stop preview around the out point. Mute changes preview only, not the exported audio.
- Export an MP4 (H.264/AAC) or WebM (VP9/Opus). Compatible encoded tracks can be copied; otherwise the browser re-encodes. Export runs in a dedicated worker, can be canceled, and saves a new file only after completion. Before enabling a download, the completed Blob is reopened and independently checked for the expected track layout, codecs, display dimensions, actual nonempty playable video and required audio packets, and approximate selected duration. A validation failure yields an explicit error, not a silent partial download.

### Verified combinations, not a universal codec guarantee

On this Mac, actual Chrome generated and decoded MP4 H.264/AAC, WebM VP8/Opus, a rotated 90° VFR AVC MOV and a VP8 VFR MKV. The latter two were silent test clips; output retained dimensions and VFR intervals, with rotation metadata preserved on MOV→MP4. Chrome and macOS headless WebKit 390px viewports both exported H.264/AAC MP4 from the local sample. Browser codec support differs by device and OS. No physical iPhone, Android or Windows was tested. HEVC, ProRes, AV1, unusual audio/encrypted media, multi-track editing and all other codec/profile combinations are not certified.

A selection is time-based, not a claim of exact-to-the-millisecond packet boundaries or guaranteed lossless cuts. In the 1.600s test, real decoded output duration was 1.613–1.637s depending on format/encoder; video color boundaries matched and original audio was present. The original source file is never mutated.

### Memory and privacy

Container track inspection uses a bounded 64 KiB random-read header cache and skips media payload by declared sizes; the media engine uses a file-backed BlobSource with 8 MiB cache rather than file.arrayBuffer(). Native HTMLVideoElement reads through a local object URL. Thumbnail decoding is limited to eight random samples; it is canceled before export. The output writer uses bounded 1 MiB pages, aborting before a 128 MiB output overrun. This is an output size bound, **not** a bound on browser or total process RAM; encoding, Blob and document allocations are additional. Prototype export is limited to source display pixel area <= 1920 × 1080; it does not silently resize or reduce quality. Longer/larger exports and unsupported configurations report an error. Local file handles and object URLs are released on replacement or unload. No account, network upload or persistent media cache is implemented; download is an explicit user action. Descriptive metadata is omitted from exports.

A synthetic 180-second 640×360 H.264 file padded by a valid MP4 free box to ~101 MB was imported, canceled during a transcode, and a late selection exported. This verifies large-file path behavior, not realistic high-bitrate/4K stress, total-memory bounds or phone thermal performance.

## Reproduce the actual browser acceptance

The tests generate the original colored video fixtures and a non-musical diagnostic tone; no public video/audio assets are downloaded. The local test HTTP server uses an ephemeral port with correct byte Range responses. It tests the unchanged player and editor, plus actual output decoding. It creates a ~101 MB synthetic test file under the chosen artifact directory; remove that directory when done.

Playwright-core is an optional test environment tool, not a runtime/editor dependency. Use an already installed Playwright-core and compatible browser binaries, for example:

```sh
VIDO_PLAYWRIGHT_CORE_PATH=/absolute/path/to/playwright-core \
VIDO_CHROME_EXECUTABLE=/absolute/path/to/chrome \
VIDO_WEBKIT_EXECUTABLE=/absolute/path/to/playwright/pw_run.sh \
VIDO_TEST_ARTIFACTS=/absolute/path/to/isolated/output \
pnpm run test:browser
```

If a browser executable is omitted Playwright uses its normal installed browser. Explicit VIDO_SKIP_WEBKIT=1 runs only Chromium and prints the skip, rather than certifying WebKit. VIDO_EDITOR_ONLY=1 explicitly skips the independent Vido player regressions to isolate the standalone editor; default runs still test both. VIDO_TEST_ARTIFACTS is optional (default temporary directory). The script does not require a server login, production access, network media, or the user's original browser session. Source/transformation tests inspect real decoded frames and audio samples, not only DOM. Negative tests generate actual embedded WebVTT MP4/MKV, double audio, attached MKV, and audio-only/mismatched-duration files. VIDO_REVIEW_FIXTURE_DIR is optional for an authorized reviewer to reuse their original independent samples (with-subtitle.mp4, mkv-subtitle.mkv, mp4-dual-audio.mp4, independent-long.mp4, independent-long-aligned.mp4); when omitted the self-generated regression tests still run. Do not point at a private file library without authorization. Do not run the test server in a public network.

## Architecture and release boundaries

Editor app and worker are bundled separately; the worker loads only after file import/export. Mediabunny 1.66.8 is MPL-2.0 and bundled unmodified. Keep the license and exact source availability described in THIRD_PARTY_NOTICES.md (license also in licenses/). The player package's manifest, build scripts, outputs, docs and stable public API are unchanged. Its npm files allowlist does not include editor. The public registry name vido is not assumed to identify this repository; do not infer ownership or publish to it.

Next decisions before any editor release: verify real devices, larger/high-bitrate media and storage pressure, review output codecs/third-party notices, add a direct-to-disk export for long/high-resolution work, clear localized errors and editor i18n, review copy/precision mode separately and use actual tested clips in the product site. Avoid claiming features absent from this single-clip prototype.
