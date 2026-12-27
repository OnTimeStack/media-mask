# Engineering workflow

Read RULES.md and the approved acceptance criteria before editing. Describe the user outcome, constraints and exclusions in plain language. Resolve ambiguous requirements first.

Use Eval-Driven Design (EDD). Freeze acceptance cases, failure criteria, metrics and thresholds before choosing a solution. Measure the baseline, compare alternatives on the same inputs, inspect failing slices and recheck on untouched examples. For regressions reproduce the failure and verify the fix after refactoring. Preserve existing tests, thresholds and local customizations. Check architecture, documentation and rollback. Report missing evidence. Use one agent by default. Compare matching evaluations on every affected profile. Delegate only through an approved host with separate scope and budget checks. Start read-only and withdraw delegation on regression. Keep approval, secrets and operational authority outside the repository.
