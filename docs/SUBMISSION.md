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

Under two minutes, spoken over Marion being played from start to finish.

Marion turns critical industry disasters into simulations you can play, powered by Gemini.

A refinery. A space launch. A warship. A power grid. A passenger jet. Five real disasters, and this time, you're in charge.

Let me show you.

Texas, 2024. Two workers, two identical pipes. One is safe to open. The other is full of toxic gas. Minutes from now, they'll open the wrong one.

I can talk to anyone here. So I ask the workers how they know which pipe is right. They tell me they look for an unlocked red lock.

Then I ask the day shift operator, who tells me locks don't mean anything on this unit.

That's it. That's the disaster. Two people, each holding half the truth, and neither has told the other. In real life, nobody caught it, and two workers died.

This time, I tell them to wait, and I point out the right pipe. Everyone goes home.

It works because every crew member is a separate Gemini agent that knows only what that person knew. Gemini gives them a voice. Plain code decides what happens.

Afterward, Marion shows me who knew, what nobody said, and the page of the report behind it.

But every industry has its own disasters. So I give Marion a new report, fifty-two pages long, and it builds the simulation itself.

One Gemini agent finds the facts. A second challenges who knew what. A third writes the rules. A fourth builds the world. Then code plays it fifteen hundred times, and sends the mistakes back to be fixed.

I check it against the report, sign my name, and send it to my team.

The report on that refinery took sixteen months. The next crew shouldn't have to wait.

Marion. Play the disaster. Stop the next one.

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [ ] Choose a license
