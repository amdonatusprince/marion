import type { Scenario } from '../../shared/scenario.ts';
/** Filled in with the sound step. */
export const sounds = { muted: false, begin(_s: Scenario) {}, moment(_k: string) {}, ending(_o: string) {}, mute(on: boolean) { return (this.muted = on); }, end() {} };
