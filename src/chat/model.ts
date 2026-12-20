/** What the chat prints, and what its views need of it. */
import type { News } from './news';

type Message = {
  id: string;
  /** Who wrote it, as the connection proved it (a message cannot claim a name). */
  from: string;
  name: string;
  text: string;
  at: number;
  mine: boolean;
  /** Mine, and nobody has it yet: it goes out by itself when someone can be reached. */
  unsent?: boolean;
};
/** Something that happened in the room. Each page writes its own; they are never sent. */
type NewsLine = { id: string; news: News };
type ChatLine = Message | NewsLine;

type ChatSnapshot = {
  lines: readonly ChatLine[];
  /** Messages that came while nobody was looking. */
  unread: number;
  /** There are lines to send on at all. */
  connected: boolean;
  /** The room talked before this page was there, or longer than is kept. */
  earlierGone: boolean;
};

interface ChatDesk {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ChatSnapshot;
  /** False: not connected, nothing was taken, keep the text. */
  send(text: string): boolean;
  /** The messages are on screen now, or no longer. */
  look(seen: boolean): void;
  /** What is written and not sent, kept while the chat is closed. */
  draft: string;
}

const NO_CHAT: ChatSnapshot = { lines: [], unread: 0, connected: false, earlierGone: false };

/** The longest message a page accepts. */
const MAX_TEXT = 2000;

const isNews = (line: ChatLine): line is NewsLine => 'news' in line;
/** What people wrote. */
const messagesOf = (lines: readonly ChatLine[]): Message[] => lines.filter((line): line is Message => !isNews(line));

const DAY_MS = 86_400_000;
/** The time on a message is its sender's, whose clock may be wrong: never
 *  later than now, and from long ago it cannot be. */
function saneTime(at: number, now: number): number {
  return at > now || at < now - DAY_MS ? now : at;
}

/** "9:08 PM", as this reader writes it. */
function clockTime(at: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(at);
}

export { clockTime, isNews, MAX_TEXT, messagesOf, NO_CHAT, saneTime };
export type { ChatDesk, ChatLine, ChatSnapshot, Message, NewsLine };
