# Media Mask acceptance plan

## MASK-02 implementation plan
Keep the static site and existing codecs. Extract pure mask geometry, immutable tracking and export policy. Move shared rendering below the photo and video controllers to break the cycle. Isolate detector adapters. Update documentation and record the owner decision. Compare the module graph and documentation with RC10, then run browser regressions before delivery.

## MASK-07 frame privacy and delivery

Keep processing local. Bind exports to the scanned timeline and restrict ambiguous reveals. Compare synthetic moving and single-frame inputs, verify the exported pixels and preserve the protected gates. Restore a prior reviewed tree through a PR if a regression occurs.

- Given a one-frame appearance, when exporting, then the target stays masked even between former sampling times.
- Given a crossing, cut or interrupted track, when two boxes could match, then no reveal transfers to another subject.
- Given an excessive workload, when the editor rejects the clip, then the next valid file opens normally.

## Automated tests
- Given frozen track history, when adding a detection, then previous keys remain unchanged.
- Given an unreviewed clip, when requesting export, then no conversion starts.
- Given confirmation, when changing masks, undoing edits or switching audio, then export requires a fresh confirmation.
- Given an approved graph, when the core reads the DOM, then verification fails.
- Given a missing video test command, when checking the guide, then verification fails.

## Browser checks
Manually review keyboard access, narrow screens, fast motion, occlusions and crossings. Listen for identifying audio and inspect the entire exported clip before sharing. Compare performance on target hardware. Historical classroom targets below need separately consented or synthetic inputs. They are outside the automated suite.

## Original photo scope
Test whether browser-only masking supports a staff review of one photo. Use static HTML, local detector weights and canvas. Separate detection, mask rendering and interaction. A remote service would simplify device requirements but violate local processing. The initial photo scope excluded video. Both workflows exclude identity matching and persistent storage.
1. Bundle detector and restrict network access to local assets.
2. Decode in memory, detect before displaying, pad masks and render flattened pixels.
3. Add hit testing, manual rectangles, undo and download.
4. Check in Chrome with synthetic input. Discard the test image after testing. Close the tab to stop. No school distribution before human review.

## Acceptance tests
- Given two simulated detections, when loading a pattern, then both areas are obscured before display.
- Given two masks, when clicking one, then only that region is revealed and another click restores it.
- Given a missed area, when dragging across it, then exported pixels are obscured.
- Given a failed detector, when opening a photo, then show a warning and support manual editing.
- Given an edited photo, when downloading, then preserve dimensions and exclude controls and original metadata.

## False-positive regression
Given the generated classroom scene, when detecting, then cover each of 19 faces once, including the partially hidden face, and leave raised hands clear. Compare the original 22 boxes to local crop verification and deduplicate before padding. Keep manual edits outside detection. Retest export and failure handling.

## Video MVP
Extend the static editor with a browser-only video controller and a pure geometry tracker. Share pixel rendering and use a separate video detector. Scan every frame, match nearby boxes one-to-one and interpolate short gaps without transferring visibility. Avoid biometric identity matching. Use a local WebCodecs conversion to process every exported frame independently of preview speed. Discard audio by default and omit source tags.
- Given a moving face, when reviewing, then the mask follows movement and starts hidden.
- Given a missed face, when drawing and updating a mask, then it moves between corrections and stops at the chosen end.
- Given a tracked face, when toggling it, then the change applies to its track and can be undone.
- Given a reviewed clip, when exporting, then decoded WebM frames include the masks without UI, with audio only by choice.
- Given a photo, when editing, then existing photo tests still pass.
Verify with local synthetic media. Check crossings and cuts manually before sharing. No deployment.

## Video detection regression
Given a moving classroom, when reviewing at 0, 2, 4, 6, 8 and 9.8 seconds, then compare face coverage, duplicate boxes and background masks against the previous detector. Check the walking student, profiles, small rear faces and raised hands. Evaluate a higher-resolution local YuNet pass and temporal filtering, preserve photo detection, and rerun export checks. No media in the repository.

## Preview synchronization
Given a completed scan, when opening or returning to zero, then show the first decoded frame with its own masks even if the native video cannot draw. Given playback or rapid seeks, when a frame changes, then use its presentation timestamp for both masking and edits. Check against the source decoder and verify export separately.

## GitHub Pages deployment
Given a public repository, when deploying the public directory to the root of gh-pages, then the project URL serves the local editor and bundled models. Disable Jekyll and verify both workflows under the project URL. Keep media fixtures outside Git.

## MASK-03 versioned governance
Use the existing decision and test plan. Generate a read-only GitHub workflow, compare it with a separate baseline, and verify it with the current project and disposable regressions.
- Given a modified verifier or decision record, when comparing to the base, then reject the substitution.
- Given an unchanged local model, when checking dependencies, then verify the digest without decoding it as source.

## MASK-04 reproducible environment
Keep the static server and test runner independent of production. Add a Dev Container for Python and Node, update local guidance and exercise the new governance policy against an independent copy.
- Given an unchanged checkout, when checking the profile, then it covers the local server and test runner without starting services.
- Given a deleted profile or an injected lifecycle command, when the trusted verifier runs, then delivery is blocked.

## MASK-05 export safety and verification

Keep Functional Core, Imperative Shell. Share a pure export decision between both media types. Let the browser coordinate confirmation, editing, keyboard controls and local downloads. Preserve the existing models, local processing, manual correction and silent video default.

1. Reproduce the missing review and detector outage cases with synthetic inputs. Test a healthy edit and the last decoded video frame.
2. Invalidate confirmation on file changes, edits, undo, audio changes and export. Require an active mask before any download.
3. Support keyboard selection, reveal and rectangle entry. Test a narrow viewport and measure deterministic detection examples.
4. Reconcile MASK-03 and MASK-04 with the reviewed record, check the RC13 policy separately and run browser tests against an isolated copy of the exact site. Keep the protected baseline until a separately reviewed transition.

## MASK-05 acceptance checks

- Given a detector outage or no detections, when a photo opens, then no original can be downloaded.
- Given a manual correction, when the reviewer confirms the result, then exactly one masked download is enabled.
- Given a reviewed selection, when a mask changes or all masks are revealed, then an old confirmation cannot authorize an export.
- Given a keyboard user, when a rectangle is entered or a mask toggled, then the same policy and undo rules apply as with pointer edits.
- Given a moving synthetic target, when the clip is decoded, then the expected face remains covered through the final frame and default audio is absent.
- Given an isolated regression that ignores confirmation, when the product suite runs, then the export policy test fails even if the documentation changes.
- Given a tested static site, when a release candidate is prepared, then every file must match the tested inventory before publication.
- Given two crossing detections, when both remain present, then preserve two regions without assuming identity.
- Given a short occlusion, when a face reappears within the tracking window, then interpolate the missing sample. A longer gap must not join separate tracks.
- Given a blank pattern, when running the photo detector, then expect zero regions. For two injected proposals require exactly one mask per target. For video require one automatic mask covering the known target in all 30 decoded frames, including the last.
- Given the first synthetic video frame as a photo, when the separate photo detector runs, then cover the same central target exactly once and clear the video confirmation.

## MASK-06A protected RC13 comparison

Preserve the protected verifier, application, original tests and hosting. Run an additional read-only comparison against the real predecessor using the pinned RC13 build, then run product tests on a separate runner. Validate commit subjects and PR titles, reject coauthor trailers and generate the change summary. Do not provision external services.

- Given a removed scenario or reduced assertion count, when comparing with the trusted base, then reject the regression.
- Given altered project guidance, engineering obligations, architecture or environment, when evaluating RC13 controls, then reject drift.
- Given a clean comparison, when reporting the result, then distinguish the static and product checks from independent publisher evidence.
- Given a failed transition, when retaining the prior policy and Pages branch, then keep both unchanged without skipping the required GitHub check.

## MASK-06B Standard governance

Keep the protected predecessor check and pinned RC13 comparison. Run a separate read-only Standard job against the tested commit. Require the reviewed export rule, the locked dependency inventory, local-only content policy, synthetic denial cases and a bounded export decision workload. Preserve the full browser suite and static site. Roll back the additional job through a reviewed change only.

- Given the existing protected policy, when adding Standard, then its required job name, verifier and approval rules remain unchanged.
- Given an unreviewed export, when the confirmation check is removed, then the protected workload must reject it.
- Given a changed dependency, external script source or substituted measurement adapter, when Standard runs, then it must withhold a pass.

## MASK-07 frame privacy and policy reconciliation

Keep Functional Core, Imperative Shell. For automatic detections the selection on a track means one explicitly selected observed frame. A different selection on that track replaces the previous one. Manual overlays retain their user-defined interval. Never infer identity from proximity or brightness.

- Given a hard cut with equal brightness and geometry, when one detection is revealed, then the next frame and the final exported frame remain masked.
- Given an interpolated gap or a stale whole-track flag, when rendering the video, then no automatic detection inherits permission.
- Given a reveal, reset or undo, when exporting, then require a new review and at least one hidden target.
- Given a separately reviewed migration base, when checking the candidate, then preserve prior acceptance cases, vendor pins, the browser suite, the six required checks and the independent App.
- Given a changed workflow or missing publisher result, when assessing delivery, then block the migration until revalidated.

Run isolated regressions before browser and policy comparisons. Hold deployment until the owner's separate activation and CI evidence. Revert through a reviewed change and keep protected checks active.
