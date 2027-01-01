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

## Video narration

Under two minutes. The crew speaks in the pauses.

Marion turns critical industry disasters into simulations you can play, powered by Gemini.

Five real disasters. Oil and gas. Space. Defense. Energy. Aviation.

This is Texas, 2024. Minutes from now, this crew will open the wrong pipe, and two people will die. You're in charge. So ask.

*(pause 10 seconds)*

Every crew member is a separate Gemini agent that knows only what that person knew. The warning signs are split between them, and they haven't told each other. Find the right one, and give the order.

*(pause 12 seconds)*

Everyone goes home.

Then Marion shows you who knew, what nobody said, and the page of the official report behind it.

Now, give it a new accident report. Marion builds the simulation itself.

One Gemini agent pulls out the facts, and code checks every quote. A second challenges who knew what. A third writes the rules. A fourth builds the world.

Code plays it fifteen hundred times, and sends the mistakes back to be fixed.

A person checks it and signs it off. Then the whole team can play.

Gemini reads, writes and talks. Plain code decides what happens.

The official report on that refinery took sixteen months. The next crew can play the warning before their shift.

Marion. Play the disaster. Stop the next one.

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [ ] Choose a license
