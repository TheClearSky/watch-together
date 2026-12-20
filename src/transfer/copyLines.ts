/** Copies of a film on their way to and from me, in words. */
import type { Line, LineAction } from '../requests/line';
import type { TransferView } from './downloads';
import { COPY_WAIT_MS } from './downloads';
import { formatSize } from './size';

type CopyActs = {
  cancel(): void;
  dismiss(): void;
  /** Ask for it (again); left out when nobody is there to ask. */
  again?: () => void;
  open(): void;
  saveToDevice(): void;
};

const shareDone = ({ size, done }: TransferView) => (size > 0 ? Math.min(1, done / size) : 0);
const percent = (transfer: TransferView) => Math.floor(shareDone(transfer) * 100);

function onItsWay(transfer: TransferView): Pick<Line, 'text' | 'progress' | 'after'> {
  return {
    text: `${percent(transfer)}% of ${formatSize(transfer.size)}`,
    progress: shareDone(transfer),
    after: transfer.rate > 0 ? `${formatSize(transfer.rate)}/s` : undefined,
  };
}

/** A copy I asked for. */
function incoming(transfer: TransferView, acts: CopyActs): Line | null {
  const { peerName, error, byThem } = transfer;
  const id = `copy:${transfer.id}:${transfer.status}`;
  const base = { topic: `copy:${transfer.shareId}`, id, kicker: 'A copy' };
  const again: LineAction[] = acts.again ? [{ label: 'Ask again', say: 'Ask for a copy again', hook: 'copy-again', run: acts.again }] : [];
  const over = (text: string): Line => ({ ...base, hook: 'copy-ended', text, actions: again, onDismiss: acts.dismiss, forget: acts.dismiss, folded: 'a-while', spoken: text });
  switch (transfer.status) {
    case 'asking':
      return {
        ...base,
        hook: 'copy-asked',
        strong: `Asked ${peerName} for a copy`,
        text: transfer.size > 0 ? `(${formatSize(transfer.size)})` : undefined,
        actions: [{ label: 'Cancel', say: 'Cancel asking for a copy', hook: 'copy-cancel', run: acts.cancel }],
        clock: { since: transfer.since, windowMs: COPY_WAIT_MS },
        folded: 'stays',
      };
    case 'transferring':
      return { ...base, kicker: 'Saving a copy', hook: 'copy-saving', ...onItsWay(transfer), actions: [{ label: 'Cancel', say: 'Cancel saving the copy', hook: 'copy-cancel', run: acts.cancel }], folded: 'never' };
    case 'saving':
      return { ...base, kicker: 'Saving a copy', hook: 'copy-saving', text: 'Nearly done…', progress: 1, actions: [], folded: 'never' };
    case 'done':
      return {
        ...base,
        hook: 'copy-saved',
        strong: 'Copy saved',
        text: 'to your library.',
        actions: [
          { label: 'Open', say: `Open ${transfer.name}`, hook: 'copy-open', run: acts.open },
          { label: 'Save to device', say: `Save ${transfer.name} to this device`, hook: 'copy-to-device', run: acts.saveToDevice },
        ],
        onDismiss: acts.dismiss,
        forget: acts.dismiss,
        folded: 'a-while',
        spoken: `The copy of ${transfer.name} is saved to your library.`,
      };
    case 'declined':
      return over(`${peerName} said no to a copy.`);
    case 'unanswered':
      return over(`No answer from ${peerName}.`);
    case 'cancelled':
      return byThem ? over(`${peerName} stopped sending the copy.`) : null;
    case 'failed':
      // Something to act on: it stays in the band until it is read.
      return { ...over(`No copy. ${error ?? ''}`), actions: again.map((action) => ({ ...action, label: 'Try again' })), forget: undefined };
  }
}

/** A copy I am sending. (While it is only asked for, it is a request I have to answer.) */
function outgoing(transfer: TransferView, seed: number, acts: CopyActs): Line | null {
  const { peerName, error, byThem } = transfer;
  const base = { topic: `copy-for:${transfer.id}`, id: `copy:${transfer.id}:${transfer.status}`, person: { name: peerName, seed } };
  const over = (text: string): Line => ({ ...base, hook: 'copy-sent', kicker: 'A copy', text, actions: [], onDismiss: acts.dismiss, forget: acts.dismiss, folded: 'a-while', spoken: `${peerName}: ${text}` });
  switch (transfer.status) {
    case 'transferring':
      return { ...base, kicker: 'Sending a copy', hook: 'copy-sending', ...onItsWay(transfer), actions: [{ label: 'Stop', say: `Stop sending ${peerName} a copy`, hook: 'copy-stop', run: acts.cancel }], folded: 'never' };
    case 'done':
      return over('The copy is sent.');
    case 'cancelled':
      return byThem ? over('Stopped the copy.') : null;
    case 'failed':
      return over(`The copy stopped. ${error ?? ''}`);
    default:
      return null;
  }
}

/** For the folded band, which has no room for a line: "Copy 43%". */
function copyPrint(transfers: readonly TransferView[]): { label: string; percent: number } | null {
  const moving = transfers.find((transfer) => transfer.status === 'transferring');
  return moving ? { label: moving.direction === 'in' ? 'Saving a copy' : `Sending ${moving.peerName} a copy`, percent: percent(moving) } : null;
}

export { copyPrint, incoming, outgoing };
export type { CopyActs };
