import { Button } from '../ui';

/** How this browser reaches the others. */
function ConnectionTab({ onSettings }: { onSettings(): void }) {
  return (
    <div className='wt-card-page wt-card-sec'>
      <p className='wt-card-p'>A room connects its people directly. Where two networks can’t do that (some mobile networks, some offices), a relay server of your own carries the film between them.</p>
      <div>
        <Button variant='line' icon='relay' data-wt='relay-settings' aria-haspopup='dialog' onClick={onSettings}>
          Connection settings…
        </Button>
      </div>
    </div>
  );
}

export { ConnectionTab };
