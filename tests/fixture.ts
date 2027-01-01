import type { Scenario } from '../shared/scenario.ts';

/** A made-up three-page report and the smallest scenario that can be built from it. */
export const pages = [
  'Report on the pump room event. The supervisor was not told that the second pump was still running.',
  'The mechanic saw that the pressure gauge read high at 2:05 p.m. but did not report it to the super-\nvisor.',
  'If the operator had isolated the second pump, the release would have been prevented.',
];

const c = (all: string[] = [], any: string[] = [], none: string[] = []) => ({ all, any, none });

export const fixture = (): Scenario => ({
  format: 1, id: 'pump_room', title: 'The pump room', industry: 'Testing', date: 'Never', place: 'Nowhere', hook: 'A made-up test scenario.',
  source: { title: 'Report', publisher: 'Test board', url: 'https://example.com/report.pdf', pages: 3, page_links: true },
  seat: { job: 'Supervisor', brief: ['You run the pump room.'], goal: 'Finish the shift.' },
  clock: { start: 840, length: 10, seconds_per_minute: 20 },
  facts: [
    { id: 'pump_running', statement: 'The second pump is still running.', page: 1, quote: 'the second pump was still running', known_by: [{ crew: 'operator', basis: 'confirmed' }], false_belief: false },
    { id: 'gauge_high', statement: 'The pressure gauge reads high.', page: 2, quote: 'the pressure gauge read high at 2:05 p.m.', known_by: [{ crew: 'mechanic', basis: 'confirmed' }], false_belief: false },
    { id: 'isolation_works', statement: 'Isolating the second pump stops the pressure.', page: 3, quote: 'If the operator had isolated the second pump', known_by: [], false_belief: false },
    { id: 'not_reported', statement: 'The mechanic has not reported the gauge.', page: 2, quote: 'did not report it to the supervisor', known_by: [{ crew: 'mechanic', basis: 'inferred' }], false_belief: false },
  ],
  crew: [
    { id: 'operator', job: 'Pump operator', place: 'Pump room', manner: 'Calm.', voice: 'Kore' },
    { id: 'mechanic', job: 'Mechanic', place: 'Gauge panel', manner: 'Short answers.', voice: 'Puck' },
  ],
  flags: ['isolated', 'released', 'held', 'over'],
  orders: [
    { id: 'isolate', label: 'Isolate the second pump', to: 'operator', repeat_back: 'Isolating the second pump.', when: c(['learned:pump_running']), blocked: 'Which pump? They look the same from here.', minutes: 2, sets: ['isolated'], clears: [], result: 'The second pump is isolated.', reveals: [] },
    { id: 'hold', label: 'Hold the job', to: 'mechanic', repeat_back: 'Holding the job.', when: c(), blocked: '', minutes: 0, sets: ['held'], clears: [], result: 'The job is on hold.', reveals: [] },
    { id: 'carry_on', label: 'Carry on', to: 'mechanic', repeat_back: 'Carrying on.', when: c(), blocked: '', minutes: 0, sets: [], clears: ['held'], result: 'Work carries on.', reveals: [] },
  ],
  events: [
    { id: 'resume', minute: 0, since: { flag: 'held', minutes: 3 }, when: c(['flag:held'], [], ['learned:gauge_high']), sets: [], clears: ['held'], text: 'Nobody can say what is wrong, so the job starts again.', sound: 'radio', final: false },
    { id: 'release', minute: 8, since: null, when: c([], [], ['flag:isolated', 'flag:held']), sets: ['released', 'over'], clears: [], text: 'The pipe lets go.', sound: 'hiss', final: true },
  ],
  endings: [
    { id: 'safe', title: 'The pump is isolated', outcome: 'averted', when: c(['flag:isolated'], [], ['flag:released']), text: 'The pressure falls and the job is finished safely.', support: ['isolation_works'] },
    { id: 'delayed', title: 'The job is put off', outcome: 'reduced', when: c([], [], ['flag:released']), text: 'The job waits for the next shift.', support: ['gauge_high'] },
    { id: 'real', title: 'What really happened', outcome: 'historical', when: c(), text: 'The pipe lets go, as it did that day.', support: [] },
  ],
  history: [{ minute: 1, order: 'carry_on' }],
  liberties: [],
  warning_signs: [{ text: 'A gauge that reads high and nobody mentions.', fact: 'gauge_high' }],
  scene: {
    view: '3d_site', time_of_day: 'day', moves: [],
    objects: [
      { id: 'pump_one', part: 'pump', label: 'First pump', x: 0, y: 0, z: 0, w: 2, h: 2, d: 2, page: 0, quote: '', inspect: '', reveals: [], basis: 'inferred' },
      { id: 'pump_two', part: 'pump', label: 'Second pump', x: 5, y: 0, z: 0, w: 2, h: 2, d: 2, page: 1, quote: 'the second pump was still running', inspect: 'It hums.', reveals: [], basis: 'confirmed' },
      { id: 'gauge', part: 'console', label: 'Gauge panel', x: 0, y: 0, z: 8, w: 2, h: 2, d: 1, page: 0, quote: '', inspect: 'The needle is high.', reveals: ['gauge_high'], basis: 'inferred' },
      { id: 'tank', part: 'tank', label: 'Tank', x: -12, y: 0, z: 0, w: 6, h: 6, d: 6, page: 0, quote: '', inspect: '', reveals: [], basis: 'inferred' },
    ],
    connections: [{ from: 'pump_one', to: 'tank', kind: 'pipe' }],
    hazard: { kind: 'gas', source: 'pump_two', flag: 'released', direction_deg: 90, reach_m: 30 },
  },
  review: { status: 'draft', note: '' },
});
