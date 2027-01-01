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

About 2 minutes 25 seconds. Judges watch the first two minutes, so the whole product is shown by then.

Marion turns critical industry disasters into simulations you can play, powered by Gemini.

Pilots practice for disaster in a simulator. Too many other crews just get a manual. Marion is the training manual you can play.

Take the captain's seat on Flight 173. You're circling, worried about the landing gear. Your flight engineer knows the fuel is running low, but says it too quietly. In 1978, that plane ran dry. Ten people died.

Now you run a power grid. Your screens look fine, but your alarms are dead, and nobody told you. In 2003, fifty million people lost power.

A Navy destroyer. The crew thinks the steering has failed. It only moved to the next station.

The Challenger launch. Engineers argued against it for hours. The people deciding were never told.

Different industries. The same failure. Somebody knew, and the person in charge didn't.

So in Marion, you ask. At this Texas refinery, two workers are about to open a pipe. How do they know it's the right one? They look for an unlocked red lock. But the day shift operator tells me the locks mean nothing here. Neither has told the other. So I point out the right pipe, and everyone goes home.

Every crew member is a separate Gemini agent that knows only what that person knew. Plain code decides what happens. Afterward, Marion shows who knew, and the report page behind it.

Now give Marion a new report, and it builds the simulation itself. Gemini agents find the facts, challenge who knew what, write the rules and build the world. Code plays it fifteen hundred times and sends back the mistakes. A person signs it off, and the whole team can play.

An airline. A power company. A navy. A chemical plant. A racing team. If you've written the report, you can train on it.

The report on that refinery came out sixteen months later. With Marion, the next crew could be playing it that same day.

Every critical industry has its disasters. Now every one of them can practice.

Marion. Play the disaster. Stop the next one.

## Before you submit

- [ ] Put the live link and the video link at the top of the README
- [ ] Play one disaster by voice on the live site, with a real microphone
- [ ] Open the live link in a private window, signed out of everything
- [x] Choose a license
