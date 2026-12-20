import { toaster } from '../app/toaster';
import { Button, Icon, Plate } from '../ui';

type ShowControlsProps = {
  /** How many watch my stream of this film; null while it is not shown. */
  viewers: number | null;
  /** Why I may not show it; null: I may. */
  why: string | null;
  onShow(): void;
  onStop(): void;
};

/** In the bar of a film of mine, in a room: show it to the others, or that it is showing. */
function ShowControls({ viewers, why, onShow, onStop }: ShowControlsProps) {
  if (viewers === null) {
    return (
      <span className='wt-show'>
        <Button
          variant='dark'
          size='sm'
          icon='projector'
          data-wt='share'
          title={why ?? 'The others in the room see it as you play it'}
          aria-disabled={why !== null || undefined}
          className='wt-show-btn'
          onClick={() => (why === null ? onShow() : void toaster.show({ message: why }))}
        >
          <span className='wt-show-words'>Show to the room</span>
        </Button>
        {why !== null && <span className='wt-show-why'>{why}</span>}
      </span>
    );
  }
  return (
    <span className='wt-show'>
      <Plate icon='projector' data-wt='sharing'>
        <span>
          <span className='wt-show-words'>Showing · </span>
          {viewers > 0 ? viewers : <span className='wt-show-words'>nobody yet</span>}
          {viewers > 0 && <span className='wt-show-words'> on stream</span>}
        </span>
      </Plate>
      <Button variant='act-dark' cap data-wt='share-stop' title='Stop showing this film to the room' className='wt-show-stop' onClick={onStop}>
        <Icon name='stop' className='wt-narrow-only' />
        <span className='wt-show-words'>Stop showing…</span>
      </Button>
    </span>
  );
}

export { ShowControls };
export type { ShowControlsProps };
