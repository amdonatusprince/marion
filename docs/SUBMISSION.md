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

## Video, 1 minute 54 seconds

Record the real app. Speak the lines in quotes. The limit is two minutes.

| Time | Screen | Words |
|---|---|---|
| 0:00 | Refinery, two workers at two identical pipes, clock running | "In ten minutes, this crew will open the wrong pipe. Two people will die. This really happened, in Texas, in 2024." |
| 0:09 | Hold to talk to the boilermakers: "How do you know which pipe is the right one?" Let the answer play | Say nothing. Let the crew speak. |
| 0:19 | Keep playing and don't act. The hiss starts, then the gas | "The report explaining why is 72 pages long. It came out 16 months too late." |
| 0:26 | Landing page. Let the slider move once | "Marion turns disaster reports into simulations you can play." |
| 0:31 | Play again. Ask the day shift operator, give the order, hear it repeated, say "Confirm" | "Every crew member is a separate Gemini agent that knows only what that person knew. Ask the right one, and the ending changes." |
| 0:46 | Debrief. Open a page link | "Afterward, you see who knew, what nobody said, and the page it came from." |
| 0:53 | **Upload a report.** Press "Build from the Dow report" | "Now watch Marion build a new one by itself, from a 52-page report." |
| 0:59 | Build page, "Read the report" | "Gemini reads every page and pulls out the facts. Code finds each quote in the report, or drops the fact." |
| 1:07 | "Check who knew what" | "A second agent challenges every claim about who knew what." |
| 1:12 | "Write the orders and endings" | "A third writes the rules. Code plays them 1,500 times and sends the mistakes back to be fixed." |
| 1:20 | "Build the scene", then "Test it" | "A fourth builds the scene. And if a report is too thin, Marion says so instead of guessing." |
| 1:28 | The draft. Scroll the facts beside their quotes, tick the box, type a name, press Approve | "Nobody can play it until a person checks it against the report and signs their name." |
| 1:36 | Press "Copy a link for your team", then "Play it" | "Then the whole team gets a link." |
| 1:41 | The new simulation, running | "Gemini reads, writes and talks. Plain code decides what happens." |
| 1:47 | Title and link | "Marion. Upload the report. Play the disaster. Stop the next one." |

**Recording the upload**

- The build takes three to six minutes. Record all of it, speed it up, and write "Sped up" on screen.
- Each build costs about 40 cents, and the site stops building for the day after about four. Do one practice run, then the real one.
- The five steps on the build page are the five things you describe, so let each one light up as you say its line.
- Use your own name when you approve. Players see it.

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [ ] Choose a license
