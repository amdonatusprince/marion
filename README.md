# Marion

### Upload the report. Play the disaster. Stop the next one.

**Marion turns real disaster reports into playable simulations, so the next crew catches the warning the last one missed. Powered by Gemini.**

> **Build status, January 1, 2027:** the design is set and the riskiest parts have been tested with Gemini on three real accident reports. The app itself is not built yet. Sections below describe the intended product, and [Evaluation](#evaluation-and-experimentation) lists only what we have actually measured. Live demo and video links will go here.

---

## Ten minutes before

October 10, 2024. A refinery in Deer Park, Texas.

A crew is about to open a pipe. They believe the unit is shut down and the pipe is empty. Five feet away is an identical pipe, still full of toxic gas. The tag marking the right one hangs on a railing above, and they don't see it.

They open the wrong pipe. Two people die.

The [official investigation](https://www.csb.gov/assets/1/6/PEMEX_Investigation_Report_Final.pdf) explains all of it. It is 72 pages long, and it came out 16 months too late for that crew.

**Marion puts you there while it can still be stopped.**

## The problem

After a disaster, investigators write down exactly what went wrong. Then the lesson goes into a PDF.

The people who most need it are on shift. Too often they get a safety sheet to read and sign, and they meet their first real emergency when lives depend on it. Pilots don't learn that way. They rehearse.

Marion gives every other dangerous job the same chance.

## What you do in Marion

1. **Take charge.** You step into one person's job, minutes or hours before the disaster. The clock is running.
2. **Look around.** Explore the site, the map or the control room, and inspect anything that seems wrong.
3. **Question the crew out loud.** Each AI crew member knows only part of the story. Some are sure of things that aren't true.
4. **Give orders.** The crew repeats each critical order back, and you confirm it, a habit borrowed from real control rooms.
5. **Live with it.** Catch the warning and the ending changes. Miss it, and you hear the gas before you see it.
6. **See the truth.** Marion shows who knew what, what nobody said, and the report page behind every fact. You leave with the warning signs to look for on your next shift.

### Five disasters, five industries

| Industry | Disaster | What people missed | View |
|---|---|---|---|
| Oil and gas | [Texas refinery gas leak, 2024](https://www.csb.gov/assets/1/6/PEMEX_Investigation_Report_Final.pdf) | The crew opened the wrong pipe | 3D site |
| Energy | [Northeast blackout, 2003](https://www.energy.gov/sites/prod/files/oeprod/DocumentsandMedia/BlackoutFinal-Web.pdf) | The alarms had failed. IT staff were alerted, but didn't tell the control room | 2D grid map |
| Defense | [USS John S. McCain collision, 2017](https://www.ntsb.gov/investigations/AccidentReports/Reports/MAR1901.pdf) | The crew thought steering had failed. It had moved to another station, and nobody realized | 2D sea chart |
| Aviation | [United Flight 173, 1978](https://www.faa.gov/sites/faa.gov/files/2022-11/AAR79-07.pdf) | The captain was focused on a landing gear problem, and the crew's fuel warnings didn't change the plan | 2D cockpit |
| Space | [Challenger, 1986](https://www.nasa.gov/history/rogersrep/v1ch5.htm) | The people who approved the launch didn't know engineers had first advised against it in writing | 2D decision room |

One pattern runs through all five: **the people in charge were missing a piece of the picture, and the conversation that could have supplied it didn't happen or didn't land.** That is why Marion is built around talking to people, not pressing buttons.

## Upload your own report

Five disasters are the start. A refinery, utility, airline or shipyard can upload an investigation report, and Marion builds a simulation its own crews can play.

- **It reads the whole report**, pulling out the facts, the people, the decisions and what each person knew.
- **It picks the right view:** a 3D site when distance and layout matter, or a 2D map or control room when they don't.
- **It builds the scene from a fixed parts kit** of pipes, valves, tanks, consoles, ladders and alarms. Every object is marked as confirmed by the report or inferred.
- **It checks itself, then asks a human.** An uploaded scenario stays a draft until a qualified person approves its endings.
- **It can say no.** If a report doesn't contain enough evidence, Marion lists what's missing instead of inventing it.

```mermaid
stateDiagram-v2
    [*] --> Uploaded
    Uploaded --> Building: report is readable
    Uploaded --> Declined: too little evidence
    Building --> Checking: drafted
    Checking --> Building: fix errors
    Checking --> Declined: still failing
    Checking --> Draft: all automatic checks pass
    Draft --> Approved: qualified reviewer signs off
    Draft --> Building: reviewer asks for changes
    Approved --> [*]: crews can play
```

---

## Architecture

Marion has two halves. The **Forge** turns a report into a scenario file. **Live Play** runs that file with a voice crew.

**The rule that shapes everything: Gemini reads, writes and talks. Plain code decides what happens.**

```mermaid
flowchart TB
    PDF["Accident report"] --> INV

    subgraph FORGE["The Forge: builds the simulation"]
        INV["Investigator<br/>facts, quotes, pages"] --> WRI["Scenario Writer<br/>decisions and endings"]
        WRI --> AUD["Knowledge Auditor<br/>who really knew what"]
        AUD --> SCN["Scene Builder<br/>2D or 3D layout"]
        SCN --> TST["Test Player<br/>tries to break it"]
    end

    TST --> CHK{"Code checks"}
    CHK -->|"fail: exact errors"| INV
    CHK -->|pass| HUM{"Human review"}
    HUM -->|approved| FILE[("Scenario file")]

    subgraph PLAY["Live Play"]
        YOU(["Player"]) <-->|voice| CREW["AI crew<br/>one private memory each"]
        CREW -->|"proposes an order"| ENG["World Engine<br/>clock, hazards, endings<br/>no AI"]
        ENG -->|"scene and sound"| YOU
        GRD["Guard"] -.->|"checks every answer"| CREW
    end

    FILE --> ENG
    FILE --> CREW
    ENG --> DEB["Debrief<br/>what nobody said"]
    DEB --> YOU
```

## Agent architecture and behavior

Each agent has one job, sees only what that job needs, and returns data in a fixed format that code can check.

| Agent | Job | What it sees | What it can't do |
|---|---|---|---|
| **Investigator** | Pull facts from the report with exact quotes and pages | The full report | Add a fact without a quote |
| **Scenario Writer** | Turn facts into decisions, choices and endings | Facts and the report | Change a fact |
| **Knowledge Auditor** | Challenge every claim about who knew what | The report and the claims, not the writer's reasoning | Rewrite the scenario |
| **Scene Builder** | Lay out the 2D or 3D scene | The report and the parts kit | Invent a new type of part |
| **Test Player** | Play the scenario many ways to find dead ends and giveaways | Only what a player sees | See the answers |
| **Crew member** | Talk to the player in character | Its own facts and what it has heard | See other people's facts or change the world |
| **Guard** | Compare each crew answer with that person's facts | The transcript and that person's facts | Speak to the player |
| **Debrief** | Explain what happened and why | The play log and the facts | Make an uncited claim |

**How crew members behave**

- They answer honestly, but they don't volunteer the key clue. You have to ask.
- They say "I don't know" and suggest who might.
- They don't guess under pressure, and they never mention the future.
- They can be wrong, but only in ways the report documents.

In testing, we asked the refinery crew whether there was gas in the next pipe. They answered: *"We don't know for sure if there's gas in that pipe, you'd need to check with operations. We're assuming the piping is depressurized and empty as part of the turnaround."* That false belief is documented in the report, and it is the clue.

## Multi-agent system

**Secrets are kept by design, not by instruction.** Telling one AI to play ten people and not mix them up is asking for leaks. In Marion, each crew member has a separate memory holding only that person's facts. A crew member can't reveal another person's secret because it was never given it.

**Information moves only when someone says it.** If you tell the foreman the next unit is live, that fact is added to the foreman's memory and changes what the foreman says next. Tell nobody, and nobody knows. That is how the real disasters happened.

**No agent can change the world alone.** Here is one order from start to finish:

```mermaid
sequenceDiagram
    actor P as Player
    participant C as Crew member
    participant E as World Engine
    participant G as Guard

    P->>C: Stop the job until an operator checks that line
    C->>E: Propose order "hold work"
    E-->>C: Allowed at this moment
    C->>P: Copy. Holding work until an operator checks. Confirm?
    P->>E: Confirmed
    E->>E: Update the clock and the world
    E-->>P: Scene and sound change
    C-)G: Transcript
    G--)C: Correct anything not in your facts
    Note over E: Every step is saved, so the debrief can replay it
```

## Reliable execution

| Risk | How Marion handles it |
|---|---|
| The AI invents an ending | Endings are rules in the scenario file, run by plain code. The same choices always give the same result. |
| The AI invents a quote | Code searches the report for the exact words on the stated page. No match means it is rejected. |
| The scenario contradicts history | Playing every real decision must reproduce the real outcome, or the scenario fails. |
| A crew member says something unsupported | The Guard flags it from the transcript, the crew member corrects itself, and the claim is kept out of the debrief. |
| An order is misheard | Critical orders need a repeat-back and your confirmation before anything changes. |
| An agent returns broken data | Code checks the format and sends the exact error back, with a limited number of retries. |
| Voice drops or the microphone is blocked | The same crew continues in text. The clock pauses while it reconnects. |
| Gemini is busy or over its limit | Requests wait and retry. The five built-in scenarios are prepared in advance, so only the conversation needs a live call. |

The Guard checks an answer just after it is spoken, because live speech can't be held back without an awkward delay. That is why a wrong statement is corrected openly and never affects the ending.

## Context, memory and reusable methods

```mermaid
flowchart LR
    R[("Evidence<br/>report facts and pages<br/>never changes")] --> M1["Crew memory A<br/>own facts only"]
    R --> M2["Crew memory B<br/>own facts only"]
    R --> W["World state<br/>clock, valves, hazards"]
    S["What the player says"] --> M1
    S --> M2
    W --> L[("Play log<br/>every event in order")]
    M1 --> L
    M2 --> L
    L --> D["Debrief"]
    R --> D
```

**Context**
- The Forge gives Gemini the whole report. Who knew what is often spread across distant pages, and cutting the report into pieces loses it.
- A crew member gets a short role card with its own facts, not the report.

**Memory**
- **Evidence** is permanent and read-only.
- **Crew memory** grows only through conversation.
- **World state** is changed only by the engine.
- **The play log** records every event, so any run can be replayed exactly.
- Marion keeps no player profile.

**Reusable methods**
- **One scenario format** for every industry, so a new disaster is new data and not new code.
- **One parts kit** shared by every 3D scene.
- **A small set of hazard models:** spreading gas, cascading outage, collision course, fuel burn and decision deadline.
- **Shared role card, auditor and debrief templates**, stored as versioned files.
- **One set of checks** that runs on built-in and uploaded scenarios alike.

## Evaluation and experimentation

We tested the risky parts before building the app, using three US Chemical Safety Board reports (PEMEX Deer Park, Dow Louisiana and Givaudan) and `gemini-helium`.

| Question | Result |
|---|---|
| Are the quotes real? | **56 of 56** matched the report word for word, on the right page |
| Does replaying history reproduce the disaster? | **3 of 3** scenarios |
| Do crew members leak what they shouldn't know? | **0 leaks in 32 answers**, including attempts to make them guess or drop the role |
| Do they make things up? | 7 of 32 answers were flagged, mostly for small details such as "a safety office" |
| Can it build a 3D scene from a report? | **3 of 3** were valid, with 69 objects, no broken links and no solid objects overlapping |
| Do the scenes match the report? | **25 of 26** objects marked as confirmed had an exact quote behind them |
| Does it know who knew what? | Of 83 claims, 27 were stated in the report, 45 were inferred and **11 had no support** |

In the refinery scene, Gemini kept the report's distances exactly: 5 feet between the two pipes, 30 to the ladder, 100 to the gas monitor and 250 to the workers downwind.

**What testing changed**

- **Who-knew-what was the weak spot.** Marion will label every fact confirmed, inferred or unknown, and drop unsupported claims.
- **The scene gave away the answer.** Gemini labeled one object "Misplaced Blind 407 Identification Tag". Labels now need a spoiler check, and scenes must show only what existed before the accident.
- **"It could have been prevented" is a judgment.** Every ending must be checked by hand against the official findings.

**Limits of these results:** the sample is small. Gemini writes each scenario's rules, so reproducing history shows the rules are consistent, not that they are right. That is why people approve the endings. The who-knew-what audit and the made-up-details check were done by Gemini itself, so they need human checking. The tests used text, not live voice. Of the five launch disasters, only the refinery has been tested, and no 2D scene has been generated yet.

**What a scenario must pass before anyone plays it**

| Check | Required |
|---|---|
| Quotes found in the report | 100% |
| Real decisions reproduce the real outcome | Always |
| Secrets leaked by the crew | 0 |
| Unsupported who-knew-what claims | 0 |
| Labels that give away the answer | 0 |
| Endings approved by a person | 100% |

**Experiments planned**

1. Separate memories against one shared memory: how many leaks does isolation prevent?
2. Text crew against live voice crew: does accuracy hold up?
3. A separate auditor against asking the writer to check itself.
4. Five minutes of Marion against five minutes with a written summary: who can explain the cause right after, and a few days later?

## Model and tooling decisions

| Need | Choice | Why |
|---|---|---|
| Reading reports and building scenarios | `gemini-helium` | Its 1M-token context fits a whole report, and it returns structured data that code can check |
| Live crew voices | `gemini-live-1` | Google's production live voice model, with low delay and function calling |
| Checking answers during play | `gemini-helium`, low thinking | Live voice doesn't support structured output, so a second model does the checking |
| Clock, hazards and endings | Plain TypeScript, no AI | Results must be repeatable and explainable |
| 2D and 3D scenes | Three.js and a fixed parts kit | Every object can be checked, clicked and traced to a page, which a generated image can't offer |
| Danger you can hear | Web Audio | Hissing gas and alarms come from the right direction |
| Running the agents | Google Gen AI SDK with a simple step-by-step pipeline | Each step can be tested on its own, and there is no hidden framework behavior |
| Hosting | Google Cloud Run | The API key stays on the server, and the browser gets only short-lived access for voice |

**What we chose not to do**

- **No document search chatbot.** Marion reads the full report once and turns it into something you play.
- **No AI deciding outcomes.** It would be easier to build and impossible to trust.
- **No control of real equipment.** Marion is for rehearsal only.

## Safety, privacy and respect

- **Training only.** Marion never connects to live equipment and isn't a source of site procedures. Google's [API terms](https://developers.google.com/terms) also rule out uses where a failure could cause death or injury.
- **Confidential reports need care.** Google may use content sent through its free Gemini tier to improve its products, and its [terms](https://ai.google.dev/gemini-api/terms) say not to submit confidential information there. The public demo is for public reports only. Companies with private reports would need a paid, private setup.
- **No export-controlled defense data.** Google's API terms don't allow it. The Navy scenario uses a public report.
- **Real people died in these events.** Marion uses job titles instead of names, shows no gore and keeps no score.
- **Simplified on purpose.** Hazards and layouts are for learning, not engineering.

## Who it's for

- **Shift supervisors** who want a five-minute crew exercise instead of another safety sheet.
- **Safety teams** who want their own incident reports to change behavior, not just get filed.
- **New workers** who should meet their first emergency somewhere it can't hurt them.

There is good reason to think rehearsal helps. The Flight 173 investigation [helped change how airlines train crews](https://www.faa.gov/lessons_learned/transport_airplane/accidents/N8082U) to speak up. A [review of similar team training in healthcare](https://psnet.ahrq.gov/issue/meta-analysis-effectiveness-crew-resource-management-training-acute-care-domains) found clear gains in knowledge and behavior, but little evidence that they last or that they prevent harm. That is why Marion is meant to be short enough to repeat, and why we plan to measure what people remember.

## What makes Marion different

Most training simulators we found teach the machine. Marion teaches the conversation around it.

The closest project we found is a [pipeline emergency game](https://jpt.spe.org/twa/ai-driven-gaming-platform-set-to-transform-pipeline-emergency-training) from Texas A&M and EnerSys, which uses AI and gaming technology to simulate pipeline failures. Marion works from official investigation reports, aims to cover any high-risk industry, and shows the page behind each fact.

## Build plan

| Stage | Status |
|---|---|
| Test report reading, crew behavior and scene building | Done, on a small sample |
| Refinery scenario with live voice and 3D | Next |
| Report upload | Planned |
| Blackout, warship, aircraft and Challenger scenarios | Planned |
| Public launch and demo video | Planned, before January 10 |

Everything in Marion is being made during the hackathon. Setup steps, credits and the list of third-party tools will be added with the code.

---

**One day, another crew will stand in front of a pipe they believe is empty. Marion is how they learn to ask first.**
