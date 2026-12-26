# Media Mask

Open one photo, review automatic masks, click a box to toggle it or drag to cover missed details. Download a flattened PNG. Review the export before sharing. Detection can miss faces or flag unrelated areas. Blur cannot guarantee anonymity.

## Local use
With Python 3 installed, run from the repository root:

```sh
python3 -m http.server 8174 --bind 127.0.0.1 --directory public
```

Open http://127.0.0.1:8174 in Chrome. No build or package installation is needed for the app. Photos are decoded in browser memory. Reload to clear the editor. Downloads remain on disk.

## Layout
The static page and CSS live in public. editor.js runs SSD MobileNet V1 detection, manages masks and draws the export canvas separately from DOM controls. public/vendor contains [face-api.js 0.22.2](https://github.com/justadudewhohacks/face-api.js/tree/0.22.2), its license and local model files.

## Test
With the server running, Node 24, Google Chrome and Playwright available to Node, run:

```sh
node test.cjs
```

The smoke test runs the local detector on a synthetic pattern and uses simulated boxes for repeatable editing checks. It does not measure face detection accuracy.

Uncertain detections are checked again in a local crop. Duplicate boxes are merged before manual review. Check small and partially hidden faces carefully.

## Video review in Chrome
Choose a short browser-decodable MP4, MOV or WebM. Codec support varies. Keep the tab open during analysis and export. The editor holds the exported file in memory.

- Play or scrub to review. Use the arrows beside the timeline to step one frame.
- Click a box to reveal or hide its entire track. Review the full track after revealing it. A person may span multiple tracks and a track may switch people at crossings.
- Drag to start an extra mask. Choose its number, seek forward, click Set position and redraw it. Positions interpolate between corrections. End here excludes the current frame and everything after it. Undo reverses the last edit.
- Export WebM produces VP9 video without sound by default. Keep original audio also enables preview sound and requests Opus audio in the export. Voices and background details may identify people. Review the downloaded file before sharing.

tracking.js matches geometry at six samples per second. Fast motion, cuts and occlusions can leave gaps. video.js handles review and frame processing using the bundled [Mediabunny 1.66.8](https://www.npmjs.com/package/mediabunny/v/1.66.8) browser module, distributed under the included MPL 2.0 license.

The optional video-test.cjs browser test takes a synthetic input path and a fresh output WebM path. It expects a two-second 480 × 480 clip with audio and a visible face moving horizontally over 80 pixels at 15 fps. It writes both silent and audio-enabled versions. No fixture is stored in this repository.

Video analysis uses overlapping tiles with [YuNet 2023mar](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) and [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0). Both are served locally under the licenses in public/vendor. Weak detections contribute to tracking only if a stronger detection confirms the track. This can miss brief or obscured faces. The photo detector remains unchanged.

## GitHub Pages
The site publishes the root of the gh-pages branch. After committing changes on main, publish the static directory with `git subtree push --prefix=public origin gh-pages`. Verify the Pages deployment and run the browser checks against the published URL.
