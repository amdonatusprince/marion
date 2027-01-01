# Marion build plan

Each step is tested before it is committed. A step is done only when its check passes.

| # | Step | Done when |
|---|---|---|
| 1 | Public repo and README | Repo is live, no keys or private files in it |
| 2 | This plan | Live voice and browser tokens proven to work with Gemini |
| 3 | Scenario format and World Engine | Same choices always give the same ending, history reproduces the real outcome, and every scenario has a way to win |
| 4 | The Forge: report to scenario | A real report becomes a valid scenario, and made-up quotes are rejected |
| 5 | AI crew, Guard and debrief | Crew members keep to their own facts, and the Guard catches planted errors |
| 6 | Playable 3D refinery | The whole refinery can be played from start to debrief in a browser |
| 7 | Live voice and sound | A spoken order is repeated back, confirmed and carried out |
| 8 | Four 2D disasters | Each can be lost the way it really happened, and won |
| 9 | Report upload and review | A new report becomes playable only after a person approves it |
| 10 | End-to-end tests | Browser tests, security checks and crew accuracy tests pass |
| 11 | Deployment and final README | The public link works, and the README matches what was built |

## How the code is organized

| Folder | What it holds |
|---|---|
| `shared/` | Scenario format, World Engine and checks. No AI and no network, so it can be tested on its own |
| `server/` | Gemini calls, the Forge, the crew, the Guard, short-lived voice tokens and uploads |
| `client/` | The game: 3D and 2D scenes, radio, sound and debrief |
| `scenarios/` | The five built-in disasters as data |
| `evals/` | Accuracy tests that call Gemini, with saved results |
| `tests/` | Fast tests that need no network |

## Rules we hold to

- The Gemini key stays on the server.
- Plain code decides every outcome. Gemini never does.
- Every fact carries a page and an exact quote, or it is left out.
- Crew members use job titles, not names.
- The README never claims something that isn't built and tested.
