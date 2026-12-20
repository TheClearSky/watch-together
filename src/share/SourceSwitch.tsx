import { cx, Icon, Kicker } from '../ui';

type SourceSwitchProps = {
  /** What I watch from now; a stream that is still being waited for counts. Null: neither. */
  from: 'stream' | 'copy' | null;
  /** Off, with the reason in words wherever there is no picture. */
  streamOff: boolean;
  /** Said beside "Their stream" while it does not come. */
  streamNote: string | null;
  /** The stream is on: it can be asked for afresh. */
  onReconnect: (() => void) | null;
  onStream(): void;
  onCopy(): void;
};

/** Where the film comes from: their stream, or my own copy of the same file. */
function SourceSwitch({ from, streamOff, streamNote, onReconnect, onStream, onCopy }: SourceSwitchProps) {
  return (
    <span className='wt-from'>
      <Kicker as='span' tone='dark' className='wt-from-k' aria-hidden='true'>
        Watching from
      </Kicker>
      <span className='wt-from-ways' role='radiogroup' aria-label='Source' data-wt='source'>
        <button
          type='button'
          role='radio'
          data-wt='source-stream'
          aria-checked={from === 'stream'}
          disabled={streamOff}
          className={cx('wt-from-way', from === 'stream' && 'wt-from-way--on')}
          onClick={onStream}
        >
          Their stream{streamNote && <small> ({streamNote})</small>}
        </button>
        <button type='button' role='radio' data-wt='source-copy' aria-checked={from === 'copy'} className={cx('wt-from-way', from === 'copy' && 'wt-from-way--on')} onClick={onCopy}>
          My own copy
        </button>
      </span>
      {onReconnect && (
        <button type='button' data-wt='reconnect' className='wt-bar-btn wt-from-again' aria-label='Reconnect the stream' title='Picture stuck? Ask for a fresh stream' onClick={onReconnect}>
          <Icon name='retry' />
        </button>
      )}
    </span>
  );
}

export { SourceSwitch };
