# WorkEcho reliability review — 29 November 2026

## First-pass hosted challenge

Nine typed fictional accounts were authored and frozen by an independent reviewer before the implementation agent saw the examples. Expectations were unchanged after responses. Inputs cover English, Hindi and Kannada; each language has a complete account, a partial account and another person’s account. This is a small challenge, not measured speech, real-worker or population accuracy.

- Fixture SHA-256: `8ce70bcb47aaeb522d058d7f06de674d78c12169c49b24b29633339cf6cc9ec3`.
- Tested source commit: `ddce47531b4922cd573c737b77db1388b4b4ff24`, merged as `5d5d5ee0784c10529bf845c067921b77440ed46c`.
- Deployment: `dpl_13gdqWCvc9CpeJ9JWMsEaeqDMSyw`.
- Provider/model: Gemini `gemini-3.5-flash-lite`. All nine responses used the model through the deployed Neon quota transaction.
- [Frozen inputs](../tests/fixtures/reviewer-challenge-2026-11-29.json) and [complete first-pass outputs](reviewer-challenge-results-2026-11-29.json).

| Decision type | Matched | Total |
| --- | ---: | ---: |
| Expected source excerpts | 24 | 24 |
| Expected unknown / other-person fields | 16 | 21 |
| All field decisions | 40 | 45 |
| Entire accounts | 8 | 9 |

The English other-person account incorrectly returned all five details about an aunt. Exact quotations alone did not prevent wrong attribution. Hindi and Kannada other-person accounts remained blank. The failure is retained in the published result; no expectation or original output was replaced.

## Follow-up correction

The English guard now recognizes explicit disownership such as “not mine” and third-person subjects regardless of kinship or activity verb. Context stays with that speaker until a positive own-work clause. Synthetic regressions force an incorrect model proposal and verify it is discarded, while preserving the worker’s own positive clause. These are post-challenge development regressions, not new held-out results. Broad semantic interpretation, multiple jobs and colloquial phrasing still require human confirmation.

## Additional deployed checks

- Hindi display translation preserved the 2018–2020 range and null fields.
- Declined AI and mismatched provider permission both returned rules.
- Fictional demo session was cleared afterward; no real worker session was created.
- Production alias served the tested client build. Application, Docker and hosted checks passed in [CI run 46251970462](https://github.com/ankith2409-web/scalerXwflow/actions/runs/46251970462).

The owner reported successful authenticated Wispr Notetaker import on 29 November. Automated checks separately cover transcript-only parsing, OAuth boundaries, clearing credential chunks, cached meeting state and a delayed transcript after worker handover. This is not an independent recording of a complete Wispr journey.

## Corrected release verification

The correction is deployed as `dpl_6EESP6HDrSMXyaKYF6xnx7s7qPF6`, source commit `3af4c8ea8cb66833741f298f365c0741b1ae897e`. [CI run 46252666681](https://github.com/ankith2409-web/scalerXwflow/actions/runs/46252666681) passed application, PostgreSQL, Chromium, Docker and hosted checks. All 84 unit tests passed. The independent tester also passed 14 AI tests and nine additional synthetic attribution scenarios.

The previously failing account returned all five fields blank in a post-fix hosted regression. A different fictional account describing the worker’s own joint work retained useful fields, was confirmed with its original source and Gemini permission, and appeared in one new staff comparison. Test records and the demo session were cleared afterward; no real worker session was created. [Post-fix verification output](reviewer-followup-verification-2026-11-29.json) is separate from the unchanged original challenge result.

These are known-case regression and functional checks, not a new unseen benchmark.

## Review verdict

The three-agent review estimated Voice/Wispr at 8–8.5/10, AI usefulness/reliability at 12/15 and the project at about 77/100 using a heuristic rubric, not official hackathon weights. The final reviewer retained the 77/100 estimate after reviewing the exposed failure and correction; deployment and regression checks are now complete. Perfect scores are unsupported. A recorded voice-to-staff journey, intended-user usability sessions and substantive NGO feedback are the highest-value missing evidence. Outreach receipts do not establish user validation.
