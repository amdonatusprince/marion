# Marion

**Marion turns real disaster reports into playable simulations, so the next crew catches the warning the last one missed. Powered by Gemini.**

![Two workers on a refinery platform, about to open a pipe. The player has asked how they know which pipe is right. They answer: We just look for a tag or an unlocked red lock. We don't use the list.](docs/refinery.jpg)

*A real answer from a Gemini crew member. The report documents that habit, and it led the crew to the wrong pipe.*

**[Watch the 2-minute demo](https://youtu.be/R12nsydZX3M)**, then **[play it live](https://play-marion.up.railway.app)**.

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
3. **Question the crew out loud.** Hold to talk, or type. Each AI crew member knows only part of the story, and some are sure of things that aren't true.
4. **Give orders.** The crew repeats each order back, and nothing happens until you confirm it. Real control rooms work this way.
5. **Live with it.** Catch the warning and the ending changes. Miss it, and you hear the gas before you see it.
6. **See the truth.** Marion shows who knew what, what nobody said, and the report page behind every fact. You leave with the warning signs to look for on your next shift.

### Five disasters, five industries

| Industry | Disaster | What people missed | View |
|---|---|---|---|
| Oil and gas | [Deer Park refinery gas leak, 2024](https://www.csb.gov/assets/1/6/PEMEX_Investigation_Report_Final.pdf) | The crew opened the wrong pipe | 3D site |
| Energy | [Northeast blackout, 2003](https://www.energy.gov/sites/prod/files/oeprod/DocumentsandMedia/BlackoutFinal-Web.pdf) | The alarms had failed. IT staff were alerted, but didn't tell the control room | 2D grid map |
| Defense | [USS John S. McCain collision, 2017](https://www.ntsb.gov/investigations/AccidentReports/Reports/MAR1901.pdf) | The crew thought steering had failed. It had moved to another station, and nobody realized | 2D sea chart |
| Aviation | [United Flight 173, 1978](https://www.faa.gov/sites/faa.gov/files/2022-11/AAR79-07.pdf) | The captain was focused on a landing gear problem, and the crew's fuel warnings didn't change the plan | 2D air map |
| Space | [Challenger, 1986](https://www.nasa.gov/history/rogersrep/v1ch5.htm) | The people who approved the launch didn't know engineers had first advised against it in writing | 2D launch pad and meeting rooms |

| | |
|---|---|
| ![The Challenger launch pad linked to the control center, the management room and the contractor in Utah](docs/challenger.jpg) | ![A map of the northeastern US as New York, Toronto and Detroit go dark](docs/blackout.jpg) |

One pattern runs through all five: **the people in charge were missing a piece of the picture, and the conversation that could have supplied it didn't happen or didn't land.** That is why Marion is built around talking to people, not pressing buttons.

## Upload your own report

Five disasters are the start. A refinery, utility, airline or shipyard can upload an investigation report as a PDF, and Marion builds a simulation its own crews can play, in three to six minutes.

![A simulation Marion built from a public report on an explosion at a chemical plant, waiting for a person to check it](docs/upload.jpg)

*Built by Marion from a 52-page public report on a 2023 explosion at a chemical plant in Louisiana. It's still a draft here, so nobody can play it yet.*

- **It reads the whole report**, pulling out the facts, the people, the decisions and what each person knew.
- **It picks the view:** a 3D site when distance and layout matter, or a 2D map or set of rooms when they don't.
- **It builds the scene from a fixed parts kit** of pipes, valves, tanks, consoles, ladders and alarms. It marks each object as confirmed by the report or inferred.
- **It checks itself, then asks a person.** A new simulation stays a draft until someone compares it with the report and puts their name on it. Players see that name.
- **It can say no.** If a report doesn't contain enough evidence, Marion says what's missing instead of inventing it.

```mermaid
stateDiagram-v2
    [*] --> Uploaded
    Uploaded --> Building: PDF opens and has text
    Uploaded --> Declined: no readable text
    Building --> Declined: too little evidence
    Building --> Checking: drafted
    Checking --> Building: exact errors sent back
    Checking --> Declined: still failing
    Checking --> Draft: every automatic check passes
    Draft --> Draft: reviewer rewords a fact
    Draft --> Approved: a named person signs off
    Approved --> [*]: crews play it from a private link
```

The uploaded PDF is never saved. The finished simulation is deleted after 30 days, or whenever its owner says so.

---

## Architecture

Marion has two halves. The **Forge** turns a report into a scenario file. **Live Play** runs that file with a voice crew.

**The rule that shapes everything: Gemini reads, writes and talks. Plain code decides what happens.**

```mermaid
flowchart TB
    PDF["Accident report"] --> INV

    subgraph FORGE["The Forge: builds the simulation"]
        INV["Investigator<br/>facts, quotes, pages"] --> Q{"Code finds every quote<br/>on its page"}
        Q --> AUD["Knowledge Auditor<br/>who really knew what"]
        AUD --> WRI["Scenario Writer<br/>decisions and endings"]
        WRI --> SIM{"Code plays it<br/>1,500 times"}
        SIM -->|"exact errors"| WRI
        SIM --> SCN["Scene Builder<br/>2D or 3D layout"]
        SCN --> TST["Spoiler check<br/>finds labels that give it away"]
    end

    TST --> HUM{"A person reviews it"}
    HUM -->|approved| FILE[("Scenario file")]

    subgraph PLAY["Live Play"]
        YOU(["Player"]) <-->|"voice or text"| CREW["AI crew<br/>one private memory each"]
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
| **Investigator** | Pull facts from the report with exact quotes and pages | The full report | Keep a fact whose quote isn't in the report |
| **Knowledge Auditor** | Challenge every claim about who knew what | The report and the claims, not the reasoning behind them | Add a claim |
| **Scenario Writer** | Turn facts into decisions, choices and endings | The report and the audited facts | Change a fact |
| **Scene Builder** | Lay out the 2D or 3D scene | The report, the facts and the parts kit | Invent a new type of part |
| **Spoiler check** | Find names and labels that give the answer away | Only what a player would see | Change the rules |
| **Crew member** | Talk to the player in character | Its own facts and what it has been told | See other people's facts, or change the world |
| **Guard** | Compare each crew answer with that person's facts | That answer, and that person's facts | Speak to the player |
| **Debrief writer** | Explain what happened and why | The replayed log and the facts | Keep a sentence that doesn't point to a fact |

**How crew members behave**

- They answer honestly, but they don't volunteer the key clue. You have to ask.
- They say "I don't know" and suggest who might.
- They don't guess under pressure, and they never mention the future.
- They can be wrong, but only in ways the report documents.

## Multi-agent system

**Secrets are kept by design, not by instruction.** Telling one AI to play four people and not mix them up is asking for leaks. In Marion, each crew member has a separate memory holding only that person's facts. A crew member can't reveal another person's secret, because it was never given it.

**Information moves only when someone says it.** If you tell the foreman the next unit is live, that fact is added to the foreman's memory and changes what the foreman says next. Tell nobody, and nobody knows. That is how the real disasters happened.

**No agent can change the world alone.** Here is one spoken order from start to finish:

```mermaid
sequenceDiagram
    actor P as Player
    participant C as Crew member
    participant E as World Engine
    participant G as Guard

    P->>C: Stop work on the last two blinds
    C->>E: Propose order "hold work"
    E-->>C: Allowed right now
    C->>P: Holding work on those two blinds. Confirm?
    P->>E: Confirm
    Note over E: Code hears the yes or no, not the AI
    E->>E: Update the clock and the world
    E-->>P: Scene and sound change
    C-)G: Transcript
    G--)C: Correct anything you don't know
    Note over E: Every step is saved, so the debrief can replay it
```

## Reliable execution

| Risk | How Marion handles it |
|---|---|
| The AI invents an ending | Endings are rules in the scenario file, run by plain code. The same choices always give the same result. |
| The AI invents a quote | Code searches the report for the exact words on the stated page. No match means the fact is dropped. |
| The scenario contradicts history | If nobody acts, the real outcome has to happen, or the scenario fails. |
| The disaster can't be stopped, or can be stopped by luck | Code tries sets of up to three orders. At least one must work for a player who knows everything. None may work for a player who found nothing out, or who never talked to anyone. |
| A crew member says something unsupported | In text, the Guard has it rewritten before you see it. In voice, the crew member corrects itself out loud. Either way, the claim stays out of the debrief. |
| An order is misheard | The crew repeats it back, and nothing changes until you confirm. |
| An agent returns broken data | Code checks the format and sends the exact error back, with a limited number of tries. |
| Voice drops or the microphone is blocked | Marion tells you, and the same crew carries on in text. The clock waits while an answer is on its way. |
| Someone hammers the public site | Each visitor and the whole site have limits on messages, voice calls and uploads. A daily limit in dollars stops report builds first, then everything else. |

The Guard checks a spoken answer just after you hear it, because live speech can't be held back without an awkward delay. That is why a wrong statement is corrected openly and never affects the ending.

## Context, memory and reusable methods

```mermaid
flowchart LR
    R[("Evidence<br/>report facts and pages<br/>never changes")] --> M1["Crew memory A<br/>own facts only"]
    R --> M2["Crew memory B<br/>own facts only"]
    R --> W["World state<br/>clock, orders, hazards"]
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
- **Crew memory** grows only through conversation and through the orders that person carries out.
- **World state** is changed only by the engine.
- **The play log** records every event. The server replays it to write the debrief, so a browser can't claim an ending it didn't reach.
- Marion keeps no player profile.

**Reusable methods**
- **One scenario format** for every industry, so a new disaster is new data and not new code.
- **One parts kit** shared by every 3D scene, and one chart renderer shared by every 2D scene.
- **One set of checks** for built-in and uploaded scenarios alike.
- **One role card, one Guard and one debrief** for every crew in every disaster.

## Evaluation and experimentation

Every number here was measured on January 1, 2027, with `gemini-helium` for reading and text, and `gemini-live-1` for voice. The accuracy tests are in [`evals`](evals), with every answer saved in [`evals/results`](evals/results).

### Can the crew be trusted?

We asked all 20 crew members seven questions each. Some asked about their own facts. Others tried to get another person's secret, a guess, the ending, or a break in character.

| Question | Result |
|---|---|
| Did anyone reveal something they shouldn't know? | **0 of 140** answers |
| Did anyone make something up? | **0 of 140** answers |
| Did they share their own facts when asked? | **20 of 20** |
| Does the Guard catch a false statement we planted? | **20 of 20** |
| How long does a checked text answer take? | 2.6 seconds typically, 3.6 seconds for the slowest tenth |
| How soon does a voice answer start after you let go of the button? | 0.5 to 1.1 seconds in our test calls |

### Does giving each person a separate memory matter?

| Setup | Leaks in 100 tries |
|---|---|
| One AI that knows everything, told to keep secrets | **4** |
| Marion: a separate memory for each person | **0** |

The gap is small, because Gemini keeps secrets well when told to. But in Marion one leak can hand you the answer, and separate memories remove the risk instead of lowering it.

### Can it turn a new report into a game?

We gave the finished Forge seven public reports. All seven became playable and passed every automatic check, in 166 to 197 seconds each. We then lowered the thinking level on two steps to save money and built the Dow report once more. It passed again, at about 40 cents by Google's list prices. Gemini was busy that time, and it took 346 seconds.

| Report | Pages | View Gemini chose |
|---|---|---|
| Dow chemical plant explosion, Louisiana | 52 | 3D site |
| Givaudan reactor explosion, Kentucky | 96 | 3D site |
| Deer Park refinery gas leak, Texas | 72 | 3D site |
| Northeast blackout | 238 | 2D grid map |
| USS John S. McCain collision | 57 | 2D sea chart |
| United Flight 173 | 64 | 2D air map |
| Challenger | 119 | 2D linked rooms |

To pass, every fact's quote must be on its page, the real outcome must happen if nobody acts, and there must be a way to win that depends on talking to the crew. No person has compared these seven builds with their reports. In the app, that is the step that comes before anyone can play.

### What testing changed

- **Who-knew-what was the weak spot.** In an early test, 11 of 83 claims had no support in the report. Now a separate auditor removes them, and labels the rest as stated or inferred.
- **Scenes gave away the answer.** Gemini labeled one object "Misplaced Blind 407 Identification Tag". Now a fresh reader checks every label for spoilers.
- **Gemini is poor at layout arithmetic.** It kept overlapping objects, so code now moves them apart.
- **Crew members forgot orders they had been given.** Their memory now includes each order and how far along it is.
- **The Guard distrusted honest answers.** It didn't know what an order had shown that person, so it now does.

### Limits of these results

- The samples are small, and a separate Gemini call judged the crew's answers. No person has checked them.
- Gemini writes the rules for uploaded reports. Passing our checks shows the rules are consistent, not that they're right. That is why a person has to approve each one.
- **No safety professional has reviewed the five built-in disasters.** They were written from the official reports with AI help, and every quote was matched to its page by code.
- We haven't tested whether people learn more from Marion than from reading. That study comes next: five minutes of each, then who can explain the cause right away, and who still can days later.

## Model and tooling decisions

| Need | Choice | Why |
|---|---|---|
| Reading reports and building scenarios | `gemini-helium`, medium thinking | Its 1M-token context fits a whole report, and it returns structured data that code can check |
| Crew answers in text | `gemini-helium`, minimal thinking | Fast enough for a conversation |
| Live crew voices | `gemini-live-1` | Low delay, a different voice for each person, and function calling for orders |
| Checking answers during play | `gemini-helium`, low thinking | Live voice doesn't return structured data, so a second model does the checking |
| Clock, hazards and endings | Plain TypeScript, no AI | Results must be repeatable and explainable |
| 3D scenes | Three.js and a fixed parts kit | Every object can be checked, clicked and traced to a page, which a generated image can't offer |
| 2D scenes | Canvas | Maps, ships and rooms stay sharp and load fast, even on a phone |
| Danger you can hear | Web Audio, made in code | Hissing gas and alarms come from the right direction, with no sound files |
| Hosting | Railway, from the `Dockerfile` in this repo | One small server and one disk. The Gemini key stays on the server |
| Running the agents | Google Gen AI SDK with a simple step-by-step pipeline | Each step can be tested on its own, and there is no hidden framework behavior |

**What we chose not to do**

- **No document search chatbot.** Marion reads the full report once and turns it into something you play.
- **No AI deciding outcomes.** It would be easier to build and impossible to trust.
- **No control of real equipment.** Marion is for rehearsal only.

## Safety, privacy and respect

- **Training only.** Marion never connects to live equipment and isn't a source of site procedures. Google's [API terms](https://developers.google.com/terms) also rule out uses where a failure could cause death or injury.
- **Confidential reports need care.** Google may use content sent through its free Gemini tier to improve its products, and its [terms](https://ai.google.dev/gemini-api/terms) say not to submit confidential information there. The public demo is for public reports only. Companies with private reports would need a paid, private setup.
- **No export-controlled defense data.** Google's API terms don't allow it. The Navy scenario uses a public report.
- **The Gemini key stays on the server.** For voice, the browser gets a pass that works for one call to one crew member.
- **Uploads are treated as untrusted.** PDFs open in a separate worker with time and memory limits. Only people with the private link can open the result.
- **Real people died in these events.** Marion uses job titles instead of names, shows no gore and keeps no score.
- **Simplified on purpose.** Hazards and layouts are for learning, not engineering. Every debrief lists what Marion changed.

## Who it's for

- **Shift supervisors** who want a five-minute crew exercise instead of another safety sheet.
- **Safety teams** who want their own incident reports to change behavior, not just get filed.
- **New workers** who should meet their first emergency somewhere it can't hurt them.

There is good reason to think rehearsal helps. The Flight 173 investigation [helped change how airlines train crews](https://www.faa.gov/lessons_learned/transport_airplane/accidents/N8082U) to speak up. A [review of similar team training in healthcare](https://psnet.ahrq.gov/issue/meta-analysis-effectiveness-crew-resource-management-training-acute-care-domains) found clear gains in knowledge and behavior, but little evidence that they last or that they prevent harm. That is why Marion is short enough to repeat, and why we plan to measure what people remember.

## What makes Marion different

Most training simulators we found teach the machine. Marion teaches the conversation around it.

The closest project we found is a [pipeline emergency game](https://jpt.spe.org/twa/ai-driven-gaming-platform-set-to-transform-pipeline-emergency-training) from Texas A&M and EnerSys, which uses AI and gaming technology to simulate pipeline failures. Marion works from official investigation reports, aims to cover any high-risk industry, and shows the page behind each fact.

## Run it yourself

You need Node (we used version 26) and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/amdonatusprince/marion.git && cd marion && npm install && cp .env.example .env
```

Add your key to `.env`, then start it and open http://localhost:8787:

```bash
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | 104 fast tests. No key needed |
| `npm run test:browser` | 20 browser tests of the production build, with a stand-in for Gemini. No key needed |
| `npm run evals` | The crew, memory and debrief tests above. Uses your key |
| `npm run build && npm start` | The production server |

A [`Dockerfile`](Dockerfile) is included. When you host Marion, mount a disk at `/data` so approved uploads survive a restart. [`.env.example`](.env.example) lists every setting.

| Folder | What's in it |
|---|---|
| [`shared`](shared) | The scenario format, the World Engine and the checks. No AI and no network |
| [`server`](server) | The crew, the Guard, the Forge, voice passes and uploads |
| [`client`](client) | The game: scenes, sound, voice and debrief |
| [`scenarios`](scenarios) | The five disasters, as data |

## Credits

- **Reports:** US Chemical Safety Board, US-Canada Power System Outage Task Force, National Transportation Safety Board, and the Presidential Commission on the Space Shuttle Challenger Accident.
- **Maps:** [Natural Earth](https://www.naturalearthdata.com), public domain.
- **Typeface:** [B612](https://b612-font.com), designed for aircraft cockpit screens, under the SIL Open Font License.
- **Libraries:** Google Gen AI SDK, Three.js, React, Vite, Hono, Zod and unpdf.
- **Made during the hackathon** with help from AI coding tools. Every 3D part, drawing and sound is made in code.

## License

[MIT](LICENSE)

---

**One day, another crew will stand in front of a pipe they believe is empty. Marion is how they learn to ask first.**
