# Functional Core, Imperative Shell

The project owner chose this boundary for photo and video editing. Keeping the shared editor was cheaper but tied mask decisions to browser state. Hexagonal architecture would help with interchangeable backends, at the cost of ports we do not need today.

```mermaid
flowchart TD
  Editor[File and pointer events] --> Photos[Photo detector]
  Photos --> Geometry[Mask geometry]
  Editor --> Geometry
  Editor --> View[Canvas and overlays]
  Editor --> Video[Video controller]
  Video --> View
  Video --> Detector[Video detector]
  Video --> Geometry
  Video --> Tracking[Tracking and interpolation]
  Video --> Policy[Review policy]
  Video --> Codec[Local decoder and encoder]
```

The core accepts values and returns decisions. Only the shell accesses media, DOM, model weights and downloads. Classic scripts share a page, so load order matters. The [module record](architecture.json) captures direct dependencies and observed effects.

- **Adapter** isolates face-api and YuNet from editing. Photo boxes and raw video proposals have different contracts. Swapping them as Strategies would silently drop confidence or timing information.
- **Memento** stores bounded snapshots for undo. A restored track still needs review. Undo never restores a previous confirmation.
- **Operations** use local status messages without sending media or telemetry. Scan time grows with clip length. Export buffers the result in memory. Test on target hardware and shorten clips after memory failures. A photo detector failure needs manual masking. Video analysis failure stops the workflow.

Static checks cannot prove detector accuracy, safe sharing or absence of all runtime effects. Review the diagram, adapter contracts and browser behavior when changing a boundary.
