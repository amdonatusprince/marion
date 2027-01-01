import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const today = () => new Date().toISOString().slice(0, 10);

/** A daily limit in dollars. The total is kept on disk, so a restart doesn't hand out a second day's money. */
export class Budget {
  private day = today(); private used = 0;
  constructor(readonly max: number, private dir: string) {
    try { const s = JSON.parse(readFileSync(join(dir, 'spend.json'), 'utf8')); if (s.day === this.day && Number.isFinite(s.used)) this.used = s.used; } catch { /* nothing spent yet */ }
  }
  get spent() { if (this.day !== today()) { this.day = today(); this.used = 0; } return this.used; }
  get open() { return this.spent < this.max; }
  /** Builds cost the most, so they stop first and leave the rest of the day's money for players. */
  get roomToBuild() { return this.spent < this.max * 0.6; }
  add(dollars: number) {
    this.used = this.spent + dollars;
    try { mkdirSync(this.dir, { recursive: true }); writeFileSync(join(this.dir, 'spend.json'), JSON.stringify({ day: this.day, used: this.used })); } catch { /* the total in memory still counts */ }
  }
}
