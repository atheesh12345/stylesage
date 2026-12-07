import { AiError } from './provider.js';

/**
 * Global daily cap on AI calls (in memory; resets on restart and at UTC midnight). Per-IP limits stop
 * one visitor; this stops many visitors from exhausting the free-tier quota together.
 */
export class DailyQuota {
  private day = '';
  private used = 0;
  constructor(private readonly cap: number, private readonly now: () => Date = () => new Date()) {}

  take(): void {
    const today = this.now().toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
    }
    if (this.used >= this.cap) throw new AiError('Daily AI budget for this demo is used up', 'quota');
    this.used++;
  }

  get remaining(): number {
    return Math.max(0, this.cap - this.used);
  }
}
