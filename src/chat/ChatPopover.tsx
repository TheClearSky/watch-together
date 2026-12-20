import { useRef } from 'react';
import type { RefObject } from 'react';
import { Popover } from '../ui';
import { ChatThread } from './ChatThread';
import type { ChatDesk } from './model';

type ChatPopoverProps = {
  id: string;
  open: boolean;
  onClose(): void;
  chat: ChatDesk;
  /** CHAT, on the band or on its strip: what it points at. */
  anchor: RefObject<HTMLElement | null>;
  /** The top of whatever lies at the foot: what it stands off. */
  edge: RefObject<HTMLElement | null>;
  container: HTMLElement | null;
  onShow: boolean;
};

/** The chat, set down over the film. The film plays on underneath, and a press on it leaves the chat open. */
function ChatPopover({ id, open, onClose, chat, anchor, edge, container, onShow }: ChatPopoverProps) {
  const field = useRef<HTMLInputElement | null>(null);
  return (
    <Popover
      id={id}
      open={open}
      onClose={(reason) => {
        if (reason !== 'outside') onClose();
      }}
      anchor={anchor}
      edge={edge}
      container={container}
      label='Chat'
      heading='Chat · Not saved anywhere'
      className='wt-chat-pop'
      // Where it would bring up a keyboard over the messages, the field waits to be touched.
      initialFocus={() => (matchMedia('(pointer: coarse)').matches ? null : field.current)}
    >
      <ChatThread chat={chat} ground='paper' onShow={onShow} field={field} />
    </Popover>
  );
}

export { ChatPopover };
