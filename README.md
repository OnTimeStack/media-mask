# Media Mask

[![Open Media Mask on GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Open%20Media%20Mask-6745df?logo=github&logoColor=white)](https://ontimestack.github.io/media-mask/)

Hide faces in a photo or a short video before sharing a copy. Check detected boxes, click to reveal an allowed face and drag to cover missed details. Download a flattened PNG or a WebM video.

## Privacy and limits
Files and models are processed in the browser without uploading media to an application server. Closing the tab clears the editor. Downloads remain on disk. Detection can miss faces and blur cannot guarantee anonymity. Check every export for identifying details before sharing.

Both photos and videos require at least one hidden region and a fresh review before every download. If detection fails or finds nothing in a photo, add a manual mask first. Editing, revealing a region, changing files or audio, undoing and exporting clear the confirmation. An active mask does not prove every face is covered.

Open **Keyboard controls and precise placement** to select a region and toggle its visibility without a pointer. Enter the left edge, top edge, width and height as whole percentages of the image. The rectangle must fit and exceed five source pixels in both dimensions. Pause a video before positioning a mask.

## Local use
Open the repository in a trusted Dev Containers client or use Python 3 and Node 24 locally. The repository profile provides Python for the HTTP server and Node for tests. It does not launch services or install the separate verification CLI, Chrome, FFmpeg or Playwright. For container use, forward port 8174 to localhost only.

Run from the repository root:

```sh
python3 -m http.server 8174 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8174 in Chrome. No build or package installation is needed for the app.

## Architecture and layout
The [Functional Core, Imperative Shell design](docs/architecture.md) separates mask geometry, tracking and review policy from browser events, rendering and detector adapters. See the [acceptance plan](PLAN.md) for automated checks and manual review.

The static site lives in public. The editor coordinates photo and video workflows. Local assets in public/vendor include [face-api.js 0.22.2](https://github.com/justadudewhohacks/face-api.js/tree/0.22.2), its license and local model files.

## Tests
Use Node 24.21.0 and a trusted OTS SDLC 0.2.0-rc.13 installation. Set OTS_SDLC_CLI to the absolute path of its dist/cli.js. Install Chrome and FFmpeg with libx264 and AAC. Run the full suite from the repository root.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
```

The browser runner starts an isolated local server on a free port and removes the generated fixtures afterwards. It rejects changes to the static files during testing. For the core and governance checks alone, run

```sh
node tests/verify.cjs
```

The verifier compares the module graph with the decision, checks documentation, diagram presence and vendor changes, and runs core tests. Negative controls deliberately break an isolated copy to verify that the checks catch regressions. It uses working copy records by default. For independent comparison, set MEDIA_MASK_BASE to a trusted full Git commit containing both records. Review intentional changes to either record separately. The [documentation snapshot](docs/documentation.json) covers the supported project files. This local command does not configure Git hooks or branch protection.

To debug individual browser tests, first start the Python server above. The lockfile supplies Playwright Core 1.62.1. The generated two-second cartoon and outputs stay in a new temporary directory.

```sh
node test.cjs
work=$(mktemp -d)
node tests/fixture.cjs | ffmpeg -loglevel error -framerate 15 -f image2pipe -i - -f lavfi -i sine=duration=2 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$work/moving.mp4"
node video-test.cjs "$work/moving.mp4" "$work/out.webm"
```

Tests exercise crossings, short gaps, uncertain detections and a deliberate mutation that removes the review condition. The photo test expects zero detections on a synthetic pattern, covers two injected targets, then forces a detector error and verifies the manually corrected PNG. The video test also checks the photo detector on a positive synthetic frame. It follows a moving synthetic face, checks preview timing, requires a single automatic mask over the expected target in all 30 decoded frames, compares their pixels with the masked reference and checks silent and Opus exports. These regressions do not measure accuracy on real people.

## Video review in Chrome
Choose a short browser-decodable MP4, MOV or WebM. Codec support varies. Keep the tab open during analysis and export. The editor holds the exported file in memory.

- Play or scrub to review. Use the arrows beside the timeline to step one frame.
- Click a box to reveal or hide its entire track. Review the full track after revealing it. A person may span multiple tracks and a track may switch people at crossings.
- Drag to start an extra mask. Choose its number, seek forward, click Set position and redraw it. Positions interpolate between corrections. End here excludes the current frame and everything after it. Undo reverses the last edit.
- Confirm review of the whole clip and audio choice before each export. Editing, undoing or changing audio clears confirmation.
- Export WebM produces VP9 video without sound by default. Keep original audio also enables preview sound and requests Opus audio in the export. Voices and background details may identify people. Review the downloaded file before sharing.

tracking.js matches geometry at six samples per second. Fast motion, cuts and occlusions can leave gaps. video.js handles review and frame processing using the bundled [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) browser module, distributed under the included MPL 2.0 license.

Video analysis uses overlapping tiles with [YuNet 2023mar](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) and [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0). Both are served locally under the licenses in public/vendor. Weak detections contribute to tracking only if a stronger detection confirms the track. This can miss brief or obscured faces. The photo detector remains unchanged.

## Governance and publication

The product workflow runs the full suite on pull requests, merge groups and main. It records the tested commit and static tree. Require **Media Mask product tests** alongside **OTS SDLC governance** in the repository settings. A workflow file alone does not enforce branch protection.

**RC13 base comparison** uses an external, pinned engine and the previous trusted revision. It checks engineering and agent instructions, the approved architecture, documentation, Dev Container, bundled assets, acceptance scenarios and test assertions. A PR also needs a conventional title and commit subjects without coauthor trailers. See the workflow summary for the changelog. The separate product job tests the editor in Chrome.

**Activation status** is independent of these two jobs. The existing protected verifier stays in place. The [RC13 migration candidate](https://github.com/OnTimeStack/media-mask/tree/14469f3d60baf51c3aa394996cb4a23d178af44e) rehearses the replacement policy. Full activation needs separate base review and independent quality, security and native results for the exact workflow revision. A green comparison cannot issue those results. No telemetry or external monitoring is enabled.

GitHub Pages serves the root of gh-pages independently of main. Only publish the tested public tree from an approved commit. With current remote references, confirm the deployed tree and compare the served files before replaying the tests locally.

```sh
git diff --exit-code HEAD:public origin/gh-pages
npm run verify:pages
```

The second command contacts the public site explicitly. It checks the root page and every runtime asset against local hashes. It never sends media or executes downloaded code. A mismatch blocks verification. Smoke-test the live editor separately with synthetic inputs before sharing the link. On failure, suspend use and restore the last independently verified safe tree with release approval.
