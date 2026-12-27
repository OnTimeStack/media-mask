# Functional Core, Imperative Shell

The project owner chose this boundary for photo and video editing. Keeping the shared editor was cheaper but tied mask decisions to browser state. Hexagonal architecture would help with interchangeable backends, at the cost of ports we do not need today.

```mermaid
flowchart TD
  Editor[File, keyboard and pointer events] --> Photos[Photo detector]
  Photos --> Geometry[Mask geometry]
  Editor --> Geometry
  Editor --> View[Canvas and overlays]
  Editor --> Video[Video and export controls]
  Video --> View
  Video --> Detector[Video detector]
  Video --> Geometry
  Video --> Tracking[Tracking and interpolation]
  Video --> Policy[Photo and video review policy]
  Video --> Codec[Local decoder and encoder]
```

The core accepts values and returns decisions. Only the shell accesses media, DOM, model weights and downloads. Classic scripts share a page, so load order matters. The [module record](architecture.json) captures direct dependencies and observed effects.

- **Adapter** isolates face-api and YuNet from editing. Photo boxes and raw video proposals have different contracts. Swapping them as Strategies would silently drop confidence or timing information.
- **Memento** stores bounded snapshots for undo. Immutable key arrays are shared until a manual edit replaces one. A restored track still needs review. Undo never restores a previous confirmation.
- **Export** uses one decision for both formats. The shell reads readiness, pending edits, active masks and explicit confirmation. Both the button and the download handler consult the same rule. Each download consumes confirmation. The [video controller](../public/video.js) scans each frame and verifies packet, scan and conversion timestamps. Export also requires at least one masked frame. The [tracking rules](../public/tracking.js) treat automatic tracks as geometry only. A reveal is valid only for the selected observation at its exact presentation timestamp, even for confident matches. Manual masks use their explicit intervals. The [view](../public/view.js) labels automatic detections and uses a consistent raster path across repeated exports.
- **Operations** use local status messages without sending media or telemetry. Scan time grows with the number of frames. Byte, duration, resolution, frame and region limits bound work. Oversized clips fail closed. Export buffers the result in memory. Test on target hardware and shorten clips after memory failures. A photo detector failure needs manual masking. Video analysis failure stops the workflow.

Static checks cannot prove detector accuracy, safe sharing or absence of all runtime effects. Review the diagram, adapter contracts and browser behavior when changing a boundary.

## Regression tests

The [core tests](../tests/core.test.cjs) check both the decision and the rendered regions. After a missed frame or an abrupt appearance change, the tracker must restrict the match, clear track-wide visibility and keep the next box hidden. Equal brightness and location never establish identity. The [browser regression](../video-test.cjs) decodes the exported WebM and checks the selected frame and all 29 neighboring frames.
