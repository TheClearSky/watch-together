import { Kicker } from '../ui';
import { ChatThread } from './ChatThread';
import type { ChatDesk } from './model';

/** The chat's place on a phone held upright: under the film, always there. */
function PhoneChat({ chat, onShow, inert }: { chat: ChatDesk; onShow: boolean; inert: boolean }) {
  return (
    <section className='wt-phone-chat' data-wt='phone-chat' aria-label='Chat' inert={inert}>
      <header className='wt-phone-chat-h'>
        <Kicker as='h2'>Chat · Not saved anywhere</Kicker>
      </header>
      <ChatThread chat={chat} ground='dark' onShow={onShow} />
    </section>
  );
}

export { PhoneChat };
