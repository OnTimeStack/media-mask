# Media Mask

Hide faces in a photo or a short video before sharing a copy. Check detected boxes, click to reveal an allowed face and drag to cover missed details. Download a flattened PNG or a WebM video.

## Privacy and limits
Files and models are processed in the browser without uploading media to an application server. Closing the tab clears the editor. Downloads remain on disk. Detection can miss faces and blur cannot guarantee anonymity. Check every export for identifying details before sharing.

## Local use
With Python 3 installed, run from the repository root:

```sh
python3 -m http.server 8174 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8174 in Chrome. No build or package installation is needed for the app.

## Architecture and layout
The [Functional Core, Imperative Shell design](docs/architecture.md) separates mask geometry, tracking and review policy from browser events, rendering and detector adapters. See the [acceptance plan](PLAN.md) for automated checks and manual review.

The static site lives in public. The editor coordinates photo and video workflows. Local assets in public/vendor include [face-api.js 0.22.2](https://github.com/justadudewhohacks/face-api.js/tree/0.22.2), its license and local model files.

## Tests
Use Node 24.21 and a trusted OTS SDLC 0.2.0-rc.10 installation. Set OTS_SDLC_CLI to the absolute path of its dist/cli.js. Run from the repository root.

```sh
node tests/verify.cjs
```

The verifier compares the module graph with the decision, checks documentation, diagram presence and vendor changes, and runs core tests. Negative controls deliberately break an isolated copy to verify that the checks catch regressions. It uses working copy records by default. For independent comparison, set MEDIA_MASK_BASE to a trusted full Git commit containing both records. Review intentional changes to either record separately. The [documentation snapshot](docs/documentation.json) covers the supported project files. This local command does not configure Git hooks or branch protection.

For browser tests keep the local server running. Use Chrome, Playwright 1.62.1 available to Node and FFmpeg with libx264 and AAC. The generated two-second cartoon and outputs stay in a new temporary directory.

```sh
node test.cjs
work=$(mktemp -d)
node tests/fixture.cjs | ffmpeg -loglevel error -framerate 15 -f image2pipe -i - -f lavfi -i sine=duration=2 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$work/moving.mp4"
node video-test.cjs "$work/moving.mp4" "$work/out.webm"
```

The photo smoke test runs the local detector on a pattern and simulates boxes for editing checks. The video test follows a moving synthetic face, checks preview timing, compares decoded frames against masked pixels and checks silent and Opus exports. These regressions do not measure accuracy on real people.

## Video review in Chrome
Choose a short browser-decodable MP4, MOV or WebM. Codec support varies. Keep the tab open during analysis and export. The editor holds the exported file in memory.

- Play or scrub to review. Use the arrows beside the timeline to step one frame.
- Click a box to reveal or hide its entire track. Review the full track after revealing it. A person may span multiple tracks and a track may switch people at crossings.
- Drag to start an extra mask. Choose its number, seek forward, click Set position and redraw it. Positions interpolate between corrections. End here excludes the current frame and everything after it. Undo reverses the last edit.
- Confirm review of the whole clip and audio choice before each export. Editing, undoing or changing audio clears confirmation.
- Export WebM produces VP9 video without sound by default. Keep original audio also enables preview sound and requests Opus audio in the export. Voices and background details may identify people. Review the downloaded file before sharing.

tracking.js matches geometry at six samples per second. Fast motion, cuts and occlusions can leave gaps. video.js handles review and frame processing using the bundled [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) browser module, distributed under the included MPL 2.0 license.

Video analysis uses overlapping tiles with [YuNet 2023mar](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) and [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0). Both are served locally under the licenses in public/vendor. Weak detections contribute to tracking only if a stronger detection confirms the track. This can miss brief or obscured faces. The photo detector remains unchanged.

## GitHub Pages
The site publishes the root of the gh-pages branch. After committing changes on main, publish the static directory with `git subtree push --prefix=public origin gh-pages`. Verify the Pages deployment and run the browser checks against the published URL.

## Governance CI

The versioned GitHub workflow in `.github/workflows/ots-governance.yml` checks architecture, assets, documentation and test presence against the base revision. It runs on pull requests and default-branch pushes. The first policy needs separate review and a manual baseline run on the default branch. Protect the workflow and require its check in GitHub before relying on merge enforcement. Browser and core tests remain separate. No local hooks are required.
