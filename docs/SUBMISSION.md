# Hackathon submission

Text to paste into the submission form. Check each claim once more if the code changes.

## One line (119 characters)

Marion turns real disaster reports into playable simulations, so the next crew catches the warning the last one missed.

## How Marion uses Gemini

Marion turns official accident reports into playable simulations, and Gemini does three jobs in it at runtime.

**It builds the game.** You upload a report as a PDF. `gemini-helium` reads the whole text and returns facts with exact quotes, who knew what, the decisions, the endings, and a 2D or 3D scene, all as structured data. Each step is a separate agent. Plain code checks the work: every quote must appear on its page, and the real outcome must happen if nobody acts.

**It plays the crew.** You question crew members by voice through `gemini-live-1`, or in text. Each one has a separate memory holding only what that person knew. They propose orders through function calls, and nothing happens until you confirm.

**It checks itself.** A second Gemini call, the Guard, compares every answer with that person's facts. In our test of 140 answers, nobody revealed another person's secret.

Gemini never decides what happens. Code runs the clock, the hazards and the endings, so the same choices always give the same result.

**Disclosures.** The project was built during the hackathon with help from AI coding tools. The five built-in disasters were written from public reports with AI help, and no safety professional has reviewed them. A separate Gemini call judged our accuracy tests. We use Three.js, React, Hono, Zod, unpdf, Natural Earth maps and the B612 typeface. Marion is for rehearsal only, and the public demo is for public reports only.

## Video, 1 minute 45 seconds

Record the real app. Speak the lines in quotes.

| Time | Screen | Words |
|---|---|---|
| 0:00 | Refinery, two workers at two identical pipes, clock running | "In ten minutes, this crew will open the wrong pipe. Two people will die. This really happened, in Texas, in 2024." |
| 0:10 | Hold to talk to the boilermakers: "How do you know which pipe is the right one?" Let the answer play | Say nothing. Let the crew speak. |
| 0:22 | Keep playing and don't act. The hiss starts, then the gas | "The report explaining why is 72 pages long. It came out 16 months too late." |
| 0:34 | Landing page. Let the slider run through the disasters | "Marion turns real disaster reports into simulations you can play. Five disasters, five industries." |
| 0:44 | Play again. Ask the day shift operator, give the order, hear it repeated, say "Confirm" | "Every crew member is a separate Gemini agent that knows only what that person knew. Ask the right one, and the ending changes." |
| 1:04 | Debrief. Open a page link | "Afterward, you see who knew, what nobody said, and the page it came from." |
| 1:14 | Upload a report. Speed up the build, and say so on screen | "Any company can upload its own report. Gemini reads it, writes the rules and builds the site. Code checks every quote, and a person signs it off." |
| 1:32 | The new simulation, playable | "Gemini reads, writes and talks. Plain code decides what happens." |
| 1:40 | Title and link | "Marion. Upload the report. Play the disaster. Stop the next one." |

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [ ] Choose a license
