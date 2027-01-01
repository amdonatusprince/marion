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

Under two minutes, with pauses for the crew to speak.

Marion turns critical industry disasters into simulations you can play, powered by Gemini.

Five real disasters. Oil and gas. Space. Defense. Energy. Aviation.

This is Texas, 2024. Minutes from now, this crew will open the wrong pipe, and two people will die. The warning signs are already here. But they're split between people who haven't told each other.

You're in charge. So ask.

Every crew member is a separate Gemini agent with a private memory. It knows only what that person knew. Ask the right question, give the right order, and everyone goes home. Miss it, and history repeats.

Then Marion shows you who knew, what nobody said, and the page of the official report behind it.

These five are just the start. Give Marion an accident report, and it builds the simulation itself.

One Gemini agent pulls out the facts, and code checks every quote against the page. A second challenges who knew what. A third writes the decisions and the endings. A fourth builds the world.

Then code plays it fifteen hundred times, and sends the mistakes back to be fixed.

Fifty-two pages, turned into a playable simulation in minutes. And nobody plays it until a person signs it off.

Gemini reads, writes and talks. Plain code decides what happens.

The official report on that refinery came out sixteen months later. The next crew can play the warning before their shift.

Marion. Play the disaster. Stop the next one.

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [ ] Choose a license
