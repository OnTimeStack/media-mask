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

1. Check **Browser tests** and **Project governance** for the latest commit. Resolve conflicts and failures. If retrying, rerun **all jobs** of the affected workflow so the latest attempt contains the full evidence.
2. Open **Governance App** on main. Compare the reported source run IDs and attempts with the current PR. An older report can be superseded while newer results arrive.
3. If both source workflows passed but the report is missing, run the publisher manually on main with the open PR number. Leaving it empty checks main only. Never supply credentials in a PR.
4. Changes to the source workflow files require a separately reviewed update to the trusted digests on main before migration. Coordinate this with the repository owner and preserve the existing protection throughout.

This repository uses direct pull requests to main. Validate a separate merge-group publishing path before enabling a merge queue.

## RC13 transition

Keep all six required contexts and their publisher IDs, strict freshness, pull requests and the prohibition on bypass, deletion and force pushes. Never bootstrap from a PR head.

1. Review the exact pair of workflow hashes and job lists. Land only the publisher compatibility change through a protected PR first. It accepts the complete previous pair while main still uses it and rejects mixed pairs. Verify that the App still publishes for that main revision.
2. Prepare a separate, reviewed policy commit descending from that main. Include the canonical verifier, product and comparison workflows, transition and measurement adapters, limits, suite, instructions and reconciled records. Preserve prior acceptance cases and the original vendor inventory. Push that immutable reference separately so a full checkout includes it. No unreviewed application changes belong in that reference.
3. Set OTS_POLICY_FROM_SHA to the exact preceding main and OTS_POLICY_TO_SHA to the reviewed reference. Set OTS_GOVERNANCE_MODE to standard, OTS_TEST_FLOORS to a JSON map with js-ts at 25 and OTS_SUITE_PINS to a JSON map with js-ts at the reviewed SHA-256 of .github/ots-standard/js-ts.suite.mjs. Do not configure a second internal quality provider. Retain the separate required App checks. The browser suite requires Chrome and FFmpeg on the hosted worker.
4. Open the migration PR. Validate all six results, both complete workflow attempts and the reviewed workflow digests. The comparison checks the real event base for lost scenarios and assertions, even when the policy reference differs. Confirm the same controls on main before removing both temporary policy SHA variables. Retain the suite pin, mode and test floor. The separate deployment workflow checks these results on main.
5. If the PR fails, stop. Remove the temporary pins and keep main unchanged. After adoption revert through a separately reviewed PR, updating the publisher pins before any workflow transition. Do not disable checks or allow direct pushes.

## Website deployment

Use the GitHub Actions publishing source and restrict the github-pages environment to the main branch. Set the OTS_PAGES_ENABLED repository variable to true only after authorization. Deploy website runs on pushes to main or a manual dispatch on its current tip. PRs never deploy. The publisher and deployment jobs do not share credentials.

The reviewed ruleset names and publisher IDs are pinned in the workflow. It waits for the six results from the exact revision and rechecks them after acquiring the deployment lock. Changes to required checks need a new workflow generated with the trusted OTS SDLC Pages helper and a protected PR. Keep all six checks mandatory. Missing, ambiguous or unsuccessful results must block publication.

On a failed deployment, inspect the failed job and the site before retrying the full workflow on the current main. If the public bytes differ, disable the deployment workflow, stop pending runs, and investigate. For rollback, revert the affected source through a protected PR, verify the merged revision and enable the workflow for an authorized redeployment. Keep the previous publishing source available until the first deployment and independent public comparison succeed.
