/**
 * My messages on their way. The room's transport says who can be reached, and
 * a moment too late when somebody cannot: a direct line counts as alive for
 * some seconds after it died, the relays for half a minute. So a message is
 * kept until everyone it is for has had the time to fall silent and did not.
 * Whoever comes back before that is sent it again; every page drops a message
 * it has already (by its id), so twice is harmless and not at all is not.
 */

type Outgoing = { id: string; text: string; at: number };

type Lines = {
  /** Everyone else in the room, here or not. */
  members(): readonly string[];
  /** Those who are here. */
  here(): readonly string[];
  /** How they can be reached now; null: not at all. */
  reach(memberId: string): 'direct' | 'relay' | null;
  /** To everyone, or to one member. Rejects when it could not go out. */
  send(message: Outgoing, to?: string): Promise<void>;
};

/** Longer than the transport takes to notice that somebody is gone. */
const SURE_MS = 40_000;
const RETRY_MS = 5_000;

type Entry = { message: Outgoing; waiting: Set<string>; out: boolean; timer?: ReturnType<typeof setTimeout> };

class Outbox {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly lines: Lines,
    /** A message did go out after all (`out`), or did not. */
    private readonly onTurn: (id: string, out: boolean) => void,
    private readonly timing: { sureMs: number; retryMs: number } = { sureMs: SURE_MS, retryMs: RETRY_MS },
  ) {}

  /** False: nobody could be reached. With nobody else in the room there is nobody to miss it. */
  post(message: Outgoing): boolean {
    const members = this.lines.members();
    const out = members.length === 0 || members.some((id) => this.lines.reach(id) !== null);
    const entry: Entry = { message, waiting: new Set(out ? this.lines.here() : members), out };
    this.entries.set(message.id, entry);
    void this.broadcast(entry);
    return out;
  }

  /** Somebody can be reached (again). */
  reached(memberId: string) {
    for (const entry of this.entries.values()) if (entry.waiting.has(memberId)) void this.sendTo(entry, memberId);
  }

  clear() {
    for (const entry of this.entries.values()) clearTimeout(entry.timer);
    this.entries.clear();
  }

  private async broadcast(entry: Entry) {
    try {
      await this.lines.send(entry.message);
    } catch {
      this.turn(entry, false);
      this.later(entry, this.timing.retryMs, () => this.retry(entry));
      return;
    }
    if (entry.out) this.settleLater(entry);
  }

  /** It could not go out at all: now everyone waits for it. */
  private retry(entry: Entry) {
    const members = this.lines.members();
    if (members.length === 0) {
      this.turn(entry, true);
      void this.broadcast(entry);
      return;
    }
    for (const id of members) entry.waiting.add(id);
    for (const id of members) if (this.lines.reach(id) !== null) void this.sendTo(entry, id);
  }

  private async sendTo(entry: Entry, memberId: string) {
    const how = this.lines.reach(memberId);
    if (how === null) return;
    try {
      await this.lines.send(entry.message, memberId);
    } catch {
      this.later(entry, this.timing.retryMs, () => this.retry(entry));
      return;
    }
    if (how === 'direct') entry.waiting.delete(memberId);
    this.turn(entry, true);
    this.settleLater(entry);
  }

  private settleLater(entry: Entry) {
    this.later(entry, this.timing.sureMs, () => this.settle(entry));
  }

  /** Everyone who can still be reached has it; the relays get it once more. */
  private settle(entry: Entry) {
    const members = new Set(this.lines.members());
    for (const id of [...entry.waiting]) {
      const how = this.lines.reach(id);
      if (how === null && members.has(id)) continue;
      if (how === 'relay') void this.lines.send(entry.message, id).catch(() => {});
      entry.waiting.delete(id);
    }
    if (entry.waiting.size === 0) this.entries.delete(entry.message.id);
  }

  private turn(entry: Entry, out: boolean) {
    if (entry.out === out || this.entries.get(entry.message.id) !== entry) return;
    entry.out = out;
    this.onTurn(entry.message.id, out);
  }

  private later(entry: Entry, ms: number, run: () => void) {
    if (this.entries.get(entry.message.id) !== entry) return;
    clearTimeout(entry.timer);
    entry.timer = setTimeout(run, ms);
  }
}

export { Outbox };
export type { Lines, Outgoing };
