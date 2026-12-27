# Media Mask merge checks

Open a pull request against `main`. Keep the branch up to date. Two different publishers enforce the merge policy.

| Check | Publisher | Evidence |
| --- | --- | --- |
| OTS SDLC governance | GitHub Actions | The trusted base verifier checks the proposed tree. |
| Media Mask product tests and RC13 base comparison | GitHub Actions | Both jobs must pass, including the browser suite. |
| OTS quality js-ts | OnTimeStack SDLC Governance | A trusted runner exercises all 32 input states of the pinned export decision, kills five mutants and checks the 95th percentile of 30 timing batches. |
| OTS security js-ts | OnTimeStack SDLC Governance | The runner checks the lockfile and vendor pins, common credential patterns, first-party scripts, CSP, local assets and 31 denied export states. |
| Media Mask — Product tests and governance | OnTimeStack SDLC Governance | The private app checks the product tests, RC13 base comparison and governance jobs for the PR head. |

The publisher runs the workflow from `main` with a short-lived installation token. It reads GitHub metadata and workflow definitions. A separate read-only job runs the reviewed measurement script from main. Only the byte-pinned export function runs from the target. Only the publishing job receives an installation token. The same check also reports on main after merge. The aggregate requires all five source checks. Measurements cover the export decision and stated safeguards, not application-wide coverage or a full security audit. Main requires a PR with up-to-date checks and resolved threads. Human approval is optional. No bypass is configured. It does not certify face detection accuracy, approve a release or deploy Pages.

## Resolve a pending or failed check

1. Check **Media Mask product** and **OTS SDLC governance** for the latest commit. Resolve conflicts and failures. If retrying, rerun **all jobs** of the affected workflow so the latest attempt contains the full evidence.
2. Open **Media Mask — Verify CI and publish the governance gate** on main. Compare the reported source run IDs and attempts with the current PR. An older report can be superseded while newer results arrive.
3. If both source workflows passed but the report is missing, run the publisher manually on main with the open PR number. Leaving it empty checks main only. Never supply credentials in a PR.
4. Changes to the source workflow files require a separately reviewed update to the trusted digests on main before migration. Coordinate this with the repository owner and preserve the existing protection throughout.

This repository uses direct pull requests to main. Validate a separate merge-group publishing path before enabling a merge queue.
