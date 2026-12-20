import { PositionCard } from '../share/PositionCard';
import './join.css';

/** In the place of a page while the one that was here before a reload comes back: nothing, and words only if it takes long. */
function Settling({ code }: { code: string | null }) {
  return (
    <div className='wt-settling' data-wt='settling'>
      <p role='status'>{code ? `Back to ${code}…` : 'One moment…'}</p>
    </div>
  );
}

/** Their film was on my screen when the page was loaded again: on its way back. */
function FindingFilm({ title }: { title: string }) {
  return (
    <div className='wt-share'>
      <div className='wt-share-wait' data-wt='finding-film'>
        <PositionCard kicker='Where you were' film={title}>
          <p className='wt-poscard-say' role='status'>
            Finding the film again…
          </p>
        </PositionCard>
      </div>
    </div>
  );
}

export { FindingFilm, Settling };
