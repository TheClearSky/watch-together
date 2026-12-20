/**
 * Who has the remote of a film, and where I stand with mine, in words.
 *
 * The one who shows a film always drives it, and may give the remote to one
 * other person at a time. Pure: the same facts always print the same line.
 */
import type { ControlEnd } from '../share/shareController';
import { CONTROL_WAIT_MS } from '../share/shareController';
import type { Line, LineAction } from '../requests/line';

type RemoteFacts = {
  shareId: string;
  sharer: string;
  /** The sharer's connection is gone, for now. */
  lost: boolean;
  /** Somebody else who was given the remote. */
  holder: string | null;
  /** It was given to me. */
  mine: boolean;
  askedAt: number | null;
  end: ControlEnd | null;
};

/** What the button in the player's bar does. */
type RemoteButton = 'ask' | 'cancel' | 'held' | 'away' | 'none';

function remoteButton({ lost, holder, mine, askedAt }: RemoteFacts): RemoteButton {
  if (mine) return 'none';
  if (askedAt !== null) return 'cancel';
  if (lost) return 'away';
  return holder === null ? 'ask' : 'held';
}

/** Why there is nothing to ask for right now, beside a button that is off. */
function remoteWhy(facts: RemoteFacts): string | null {
  const button = remoteButton(facts);
  if (button === 'held') return `${facts.holder} has the remote`;
  return button === 'away' ? `Waiting for ${facts.sharer} to come back` : null;
}

function endWords({ sharer, holder, lost }: RemoteFacts, why: ControlEnd['why']): string {
  switch (why) {
    case 'refused':
      return holder === null ? `${sharer} said no.` : `${sharer} gave it to ${holder}.`;
    case 'unanswered':
      return `No answer from ${sharer}.`;
    case 'unreachable':
      return `Can’t reach ${sharer} right now.`;
    case 'lost':
      return lost ? `Lost contact with ${sharer}. Ask again when they’re back.` : `Lost contact with ${sharer}.`;
    case 'returned':
      return holder === null ? `The remote is back with ${sharer}.` : `${holder} has the remote now.`;
  }
}

type RemoteActs = { ask(): void; cancel(): void; forget(): void };

/** My line about the remote of somebody else's film; null when there is nothing to say. */
function remoteLine(facts: RemoteFacts, acts: RemoteActs): Line | null {
  const { shareId, sharer, lost, mine, askedAt, end } = facts;
  const base = { topic: `remote:${shareId}`, kicker: 'The remote' };
  if (mine) {
    const text = lost ? `Waiting for ${sharer} to come back` : `${sharer} can take it back`;
    return { ...base, id: `remote:${shareId}:mine`, hook: 'has-control', strong: 'You have the remote', text: `· ${text}`, actions: [], folded: 'a-while', spoken: `You have the remote. ${text}.` };
  }
  if (askedAt !== null) {
    return {
      ...base,
      id: `remote:${shareId}:asked:${askedAt}`,
      hook: 'remote-asked',
      strong: 'Asked for the remote…',
      actions: [{ label: 'Cancel', say: 'Cancel asking for the remote', hook: 'ask-cancel', run: acts.cancel }],
      clock: { since: askedAt, windowMs: CONTROL_WAIT_MS },
      folded: 'stays',
    };
  }
  if (end === null) return null;
  const text = endWords(facts, end.why);
  const again: LineAction = { label: 'Ask again', say: 'Ask for the remote again', hook: 'ask-again', run: acts.ask };
  return {
    ...base,
    id: `remote:${shareId}:${end.why}:${end.at}`,
    hook: 'remote-ended',
    text,
    actions: remoteButton(facts) === 'ask' ? [again] : [],
    onDismiss: acts.forget,
    forget: acts.forget,
    folded: 'a-while',
    spoken: text,
  };
}

/** On my own film: somebody has its remote. */
function givenLine(shareId: string, holder: { name: string; here: boolean }, takeBack: () => void): Line {
  return {
    topic: `given:${shareId}`,
    id: `given:${shareId}:${holder.name}:${holder.here}`,
    hook: 'remote-given',
    kicker: 'The remote',
    ...(holder.here ? { strong: `${holder.name} has the remote` } : { text: `Lost contact with ${holder.name}, who has the remote.` }),
    actions: [{ label: 'Take back', say: `Take the remote back from ${holder.name}`, hook: 'line-take-back', run: takeBack }],
    folded: holder.here ? 'never' : 'stays',
    // Beside their name in the line of names, while they are in it.
    unlessNamed: holder.here,
    spoken: holder.here ? undefined : `Lost contact with ${holder.name}, who has the remote.`,
  };
}

/** The remote came back to me without my doing. */
function cameBack(name: string, left: boolean): string {
  return `${left ? `${name} left` : `Lost contact with ${name}`}. The remote is back with you.`;
}

export { cameBack, givenLine, remoteButton, remoteLine, remoteWhy };
export type { RemoteFacts };
