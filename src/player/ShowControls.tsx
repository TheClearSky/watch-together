import { Button, Icon, Plate } from '../ui';

type ShowControlsProps = {
  /** How many watch my stream of this film; null while it is not shown. */
  viewers: number | null;
  inRoom: boolean;
  onShow(): void;
  onStop(): void;
};

/** In the bar of a film of mine: show it to the room, or that it is showing. */
function ShowControls({ viewers, inRoom, onShow, onStop }: ShowControlsProps) {
  if (viewers === null) {
    return (
      <Button
        variant='dark'
        size='sm'
        icon='projector'
        data-wt='share'
        aria-label='Share with the room'
        title={inRoom ? 'Share this video with the room' : 'Create or join a room to share'}
        className='wt-show-btn'
        onClick={onShow}
      >
        <span className='wt-show-words'>Share</span>
      </Button>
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
      <Button variant='act-dark' cap data-wt='share-stop' aria-label='Stop showing' title='Stop showing this film to the room' className='wt-show-stop' onClick={onStop}>
        <Icon name='stop' className='wt-narrow-only' />
        <span className='wt-show-words'>Stop showing</span>
      </Button>
    </span>
  );
}

export { ShowControls };
export type { ShowControlsProps };
