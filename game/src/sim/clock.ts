// The calendar. Time is counted in hours since the first midnight; a day lasts 15 minutes at normal speed, a season 16 days (4 hours) and a year four seasons.
/** Real seconds of one game hour at normal speed. */
export const HOUR = 900 / 24;
/** How much faster time runs at each setting of the speed buttons. */
export const SPEEDS = [0, 1, 3, 8, 40];
/** The setting that hurries on to the next thing that matters. */
export const HASTE = 4;
export const SEASON = 16, YEAR = SEASON * 4, YEAR0 = 2027, MORNING = 8;
/** Steps of the simulation in one hour. The campaign takes things a little slower. */
export const PACE = 30, CALM = 20;
export const SEASONS = ['tavasz', 'nyár', 'ősz', 'tél'] as const;

const two = (v: number) => String(v).padStart(2, '0');
export const dayOf = (clock: number) => Math.floor(clock / 24);
export const hourOf = (clock: number) => ((clock % 24) + 24) % 24;
export const seasonOf = (clock: number) => Math.floor(dayOf(clock) % YEAR / SEASON);
/** Place in the year on a 360-degree dial that starts in midwinter; the game begins on the first day of spring. */
export const dial = (clock: number) => (45 + clock / 24 / YEAR * 360) % 360;
export const time = (clock: number) => { const m = Math.floor(hourOf(clock) * 12 + 1e-5) % 288; return `${two(Math.floor(m / 12))}:${two(m % 12 * 5)}`; };
export const date = (clock: number) => `${YEAR0 + Math.floor(dayOf(clock) / YEAR)}. ${SEASONS[seasonOf(clock)]}, ${dayOf(clock) % SEASON + 1}. nap`;
export const stamp = (clock: number) => `${date(clock + 1e-6)}, ${time(clock)}`;
/** Cities saved before the calendar changed counted 360 days to a year. */
export const fromDays = (day: number) => Math.max(0, Math.floor((day - 45) / 360 * YEAR)) * 24 + MORNING;
/** "3 óra" or "2,5 nap". */
export const span = (hours: number) => hours < 24 ? `${Math.max(1, Math.round(hours))} óra` : `${(Math.round(hours / 12) / 2).toLocaleString('hu-HU')} nap`;
