import { createHash } from "node:crypto";

export const day = 86_400_000;
const hour = 3_600_000;
const weekend = (date: Date) => date.getUTCDay() % 6 === 0;

// Counts working days. Day 0 is the last one that has at least an hour of history.
export function calendar(now: Date) {
  const anchor = new Date(now);
  if (now.getUTCHours() < 8) anchor.setUTCDate(anchor.getUTCDate() - 1);
  anchor.setUTCHours(0, 0, 0, 0);
  while (weekend(anchor)) anchor.setUTCDate(anchor.getUTCDate() - 1);

  function date(offset: number) {
    const result = new Date(anchor);
    for (let left = Math.abs(offset); left > 0;) {
      result.setUTCDate(result.getUTCDate() + Math.sign(offset));
      if (!weekend(result)) left--;
    }
    return result;
  }
  // A share of the office hours, 07:00 to 16:00 UTC. Never later than the time of loading.
  function moment(offset: number, share: number) {
    const start = +date(offset) + 7 * hour;
    const end = Math.min(start + 9 * hour, +now);
    return new Date(Math.floor(start + (end - start) * share));
  }
  return { date, moment };
}

// The daily maintenance job runs at 05:00 UTC.
export function nextMaintenance(after: number) {
  const run = new Date(after);
  run.setUTCHours(5, 0, 1, 0);
  if (+run < after) run.setUTCDate(run.getUTCDate() + 1);
  return run;
}

// The same card always gets the same times of day.
export function generator(seed: string) {
  let state = createHash("sha256").update(seed).digest().readUInt32LE();
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
