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
ffmpeg -loglevel error -i "$work/moving.mp4" -vf "drawbox=x=0:y=0:w=iw:h=ih:color=gray:t=fill:enable='not(eq(n,1))'" -an -c:v libx264 -pix_fmt yuv420p "$work/brief.mp4"
node video-test.cjs "$work/moving.mp4" "$work/out.webm" "$work/brief.mp4"
```

Tests exercise crossings, short gaps, uncertain detections and two deliberate mutations that remove the review condition or transfer a reveal. The photo test expects zero detections on a synthetic pattern, covers two injected targets, then forces a detector error and verifies the manually corrected PNG. The video test also checks the photo detector on a positive synthetic frame. It follows a moving synthetic face, checks preview timing, requires a single automatic mask over the expected target in all 30 decoded frames, compares their pixels with the masked reference and checks silent and Opus exports. A second clip contains a face in frame 1 only. The test checks mask geometry, pixel change and detection on the decoded export. These regressions do not measure accuracy on real people.

## Video review in Chrome
Choose a short browser-decodable MP4, MOV or WebM. Codec support varies. Keep the tab open during analysis and export. The editor analyzes every decoded frame locally. Limit input to 60 seconds, 100 MiB, 1,800 frames, 1,920 pixels on the longer side and 2,073,600 pixels per frame. Output is buffered up to 128 MiB. Dense scenes can exceed the tracking budget. Trim or downscale the clip when prompted. These limits do not guarantee adequate memory on every device.

- Play or scrub to review. Use the arrows beside the timeline to step one frame.
- Pause and click a detected box to reveal or hide just the displayed frame. Only one frame per automatic track can be visible at a time. Manual masks retain their selected time interval. Revealing another frame hides the previous one. Review the full track after revealing it. A person may span multiple tracks and a track may switch people at crossings.
- Drag to start an extra mask. Choose its number, seek forward, click Set position and redraw it. Positions interpolate between corrections. End here excludes the current frame and everything after it. Undo reverses the last edit.
- Confirm review of the whole clip and audio choice before each export. Editing, undoing or changing audio clears confirmation.
- Export WebM produces VP9 video without sound by default. Keep original audio also enables preview sound and requests Opus audio in the export. Voices and background details may identify people. Review the downloaded file before sharing.

tracking.js compares geometry at each decoded frame. The tracker flags overlap, competing assignments, missed frames and sudden changes. Even a confident match never carries a reveal to a different frame. This heuristic can still miss identity switches. video.js handles review and frame processing using the bundled [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) browser module, distributed under the included MPL 2.0 license.

Video analysis uses overlapping tiles with [YuNet 2023mar](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) and [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0). Both are served locally under the licenses in public/vendor. Weak-only tracks stay masked by default and allow only a frame-specific reveal. This can miss brief or obscured faces. The photo detector remains unchanged.

## Governance and publication

Main requires a pull request and six [merge checks](https://github.com/OnTimeStack/media-mask/blob/main/.github/GOVERNANCE.md). GitHub Actions runs product tests, the RC13 base comparison and a base-pinned governance verifier. A private app reports independent quality and security checks plus the combined result. These checks cover the export rule, selected integrity controls and synthetic tests. They do not certify privacy or real-world detection accuracy.

### Standard checks and private publisher

**Standard** uses GitHub Actions with read-only jobs. Keep the existing **OTS SDLC governance** check. The separate **Product checks** job requires three successful results for the candidate.

- **Media Mask product tests** runs the Node and Chrome suites, checks the exported files and records the tested site tree.
- **RC13 base comparison** checks the previous revision with a pinned engine. It protects engineering records, architecture, documentation, instructions, Dev Container, assets, scenarios and assertions. PRs also require conventional titles and commit subjects without coauthor trailers.
- **Export safeguards** uses the reviewed base adapter on a separate worker. It tests all 32 export states, five mutations, restoration and the timing of 30 batches of 320 decisions. Coverage applies only to the single return statement of the reviewed export rule. The job checks common credential patterns, dependency pins, first-party scripts and local asset loading. These checks do not establish detector accuracy or replace a security audit.

**Activation** requires a separately reviewed baseline. See the migration sequence in .github/GOVERNANCE.md. The private App remains an additional required gate for this project. Standard itself requires no private publisher. Local results do not prove remote activation.

### Website deployment

[Deploy website](https://github.com/OnTimeStack/media-mask/actions/workflows/deploy-website.yml) runs after each push to main when OTS_PAGES_ENABLED is true. It waits for all six checks on the merged commit, packages only public/ and checks the current revision and publishers again before publishing. GitHub Pages uses the GitHub Actions source. The github-pages environment accepts only main.

The workflow compares the served files with the approved commit. To independently verify the site and replay the browser tests with synthetic media, start from the current main and run the following command.

```sh
npm run verify:pages
```

The command checks public files against local hashes. It never sends media or runs downloaded code. A failed post-deploy check means the site needs investigation. See the [deployment procedure](https://github.com/OnTimeStack/media-mask/blob/main/.github/GOVERNANCE.md#website-deployment) for recovery.
