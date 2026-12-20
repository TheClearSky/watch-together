import { useSyncExternalStore } from 'react';
import type { ShareController } from '../share/shareController';

const SMALL_BUTTON =
  'cursor-pointer rounded px-2 py-1 text-[12px] hover:bg-secondary-dark-gray disabled:cursor-default disabled:opacity-40 pointer-coarse:px-3 pointer-coarse:py-2 pointer-coarse:text-[14px]';
const SECTION_TITLE = 'mb-2 text-[11px] font-semibold tracking-[0.12em] text-primary-light-gray uppercase';

/** What is being shared in the room, and my own shares with their controls. */
function SharesSection({
  shares,
  nameOf,
  onWatch,
  onGoToTab,
  onStop,
}: {
  shares: ShareController;
  nameOf(memberId: string): string;
  onWatch(shareId: string): void;
  onGoToTab(tabId: string): void;
  /** Asks first, where somebody would notice. */
  onStop(shareId: string): void;
}) {
  const snapshot = useSyncExternalStore(shares.subscribe, shares.getSnapshot);
  return (
    <>
      {snapshot.mine.length > 0 && (
        <section className='border-b border-secondary-dark-gray p-3'>
          <h3 className={SECTION_TITLE}>You are sharing</h3>
          <ul className='flex flex-col gap-3'>
            {snapshot.mine.map((share) => (
              <li key={share.shareId} className='flex flex-col gap-1'>
                <div className='flex items-center gap-2'>
                  <span className='min-w-0 flex-1 truncate'>📡 {share.title}</span>
                  <span className='text-[11px] text-primary-light-gray'>
                    {share.streamViewers} streaming
                  </span>
                </div>
                <div className='flex flex-wrap gap-1'>
                  <button type='button' className={SMALL_BUTTON} onClick={() => onGoToTab(share.tabId)}>
                    Go to tab
                  </button>
                  {share.controller && (
                    <button type='button' data-wt='take-back' className={SMALL_BUTTON} onClick={() => shares.grantControl(share.shareId, null)}>
                      Take back control from {nameOf(share.controller)}
                    </button>
                  )}
                  <button type='button' data-wt='panel-share-stop' className={`${SMALL_BUTTON} text-status-errored`} onClick={() => onStop(share.shareId)}>
                    Stop showing…
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className='border-b border-secondary-dark-gray p-3'>
        <h3 className={SECTION_TITLE}>Shared in the room</h3>
        {snapshot.shares.length === 0 ? (
          <p className='text-primary-light-gray'>
            Nothing yet. Open a film and press <strong>Show to the room</strong> in its bar to watch it together.
          </p>
        ) : (
          <ul className='flex flex-col gap-2'>
            {snapshot.shares.map((share) => (
              <li key={share.shareId} className='flex items-center gap-2'>
                <span className='min-w-0 flex-1 truncate'>
                  📡 {share.title}
                  <span className='text-primary-light-gray'> — {share.sharerName}</span>
                  {share.lost && <span className='text-status-warning'> (reconnecting)</span>}
                </span>
                <button type='button' data-wt='watch' className={`${SMALL_BUTTON} bg-accent text-primary-black`} onClick={() => onWatch(share.shareId)}>
                  Watch
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export { SharesSection };
