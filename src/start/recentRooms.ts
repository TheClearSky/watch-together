import { readPreference, writePreference } from '../storage';

/**
 * The rooms I was in last, newest first. Kept in this browser only, never sent
 * anywhere: just the room's name and when I was last in it.
 */
type RecentRoom = { code: string; seen: number };

const KEY = 'recent-rooms';
const MOST = 6;

const isRooms = (value: unknown): value is RecentRoom[] =>
  Array.isArray(value) &&
  value.every((room) => typeof room === 'object' && room !== null && typeof (room as RecentRoom).code === 'string' && Number.isFinite((room as RecentRoom).seen));

/** The room I am in, or have just left, goes on top. */
function withRoom(rooms: readonly RecentRoom[], code: string, seen: number): RecentRoom[] {
  return [{ code, seen }, ...rooms.filter((room) => room.code !== code)].slice(0, MOST);
}

const readRooms = (): RecentRoom[] => readPreference<RecentRoom[]>(KEY, [], isRooms);

/** Both read again before writing: another tab may have written since. */
function noteRoom(code: string, seen: number): RecentRoom[] {
  const rooms = withRoom(readRooms(), code, seen);
  writePreference(KEY, rooms);
  return rooms;
}
function forgetRoom(code: string): RecentRoom[] {
  const rooms = readRooms().filter((room) => room.code !== code);
  writePreference(KEY, rooms);
  return rooms;
}

const DAY_MS = 86_400_000;

/** When it was, as one would say it: "today", "yesterday", "last Friday", "12 December". */
function whenWords(seen: number, now: number): string {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  // Rounded: a day with a clock change is 23 or 25 hours long.
  const days = Math.round((midnight(now) - midnight(seen)) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  const day = new Date(seen);
  if (days < 7) return `last ${day.toLocaleDateString('en', { weekday: 'long' })}`;
  const sameYear = day.getFullYear() === new Date(now).getFullYear();
  return day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

export { forgetRoom, noteRoom, readRooms, whenWords, withRoom };
export type { RecentRoom };
