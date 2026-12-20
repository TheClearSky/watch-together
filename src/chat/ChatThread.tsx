import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { Button, Field, Icon, RemoteMark } from '../ui';
import { useFollow } from './follow';
import { clockTime, isNews, MAX_TEXT } from './model';
import type { ChatDesk, Message } from './model';
import { newsWords } from './news';
import type { News } from './news';
import './chat.css';

/** Unread messages are those that came while nobody could see them: the chat
 *  closed, something lying over it, or this page behind another one. */
function useLook(chat: ChatDesk, onShow: boolean) {
  useEffect(() => {
    if (!onShow) return undefined;
    const look = () => chat.look(document.visibilityState === 'visible');
    look();
    document.addEventListener('visibilitychange', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
      chat.look(false);
    };
  }, [chat, onShow]);
}

function NewsRow({ news }: { news: News }) {
  const { before, holder, after } = newsWords(news);
  return (
    <p className='wt-chat-news' data-wt='chat-news'>
      <span>
        {before}
        {holder !== undefined && (
          <RemoteMark context='chat' holder>
            {holder}
          </RemoteMark>
        )}
        {after}
      </span>
    </p>
  );
}

function MessageRow({ message }: { message: Message }) {
  return (
    <div className='wt-chat-line' data-wt='chat-line'>
      <p className='wt-chat-h'>
        <span className='wt-chat-name'>{message.name}</span>
        <time className='wt-chat-time' dateTime={new Date(message.at).toISOString()}>
          {clockTime(message.at)}
        </time>
      </p>
      <p className='wt-chat-text'>{message.text}</p>
      {message.unsent && (
        <p className='wt-chat-unsent' data-wt='unsent' title='Nobody could be reached. It goes out by itself as soon as someone can.'>
          <Icon name='clock' size={14} /> Not sent yet
        </p>
      )}
    </div>
  );
}

/** Enter that ends a word in an input method (Hindi, Japanese) sends nothing.
 *  Safari ends the composition first and tells only by the old key code. */
const isComposing = (event: KeyboardEvent) => event.nativeEvent.isComposing || event.keyCode === 229;

function Composer({ chat, connected, ground, field }: { chat: ChatDesk; connected: boolean; ground: 'paper' | 'dark'; field?: Ref<HTMLInputElement> }) {
  const [text, setText] = useState(chat.draft);
  const composing = useRef(false);
  const note = useId();
  const write = (next: string) => {
    chat.draft = next;
    setText(next);
  };
  return (
    <>
      {!connected && (
        <p role='status' id={note} className='wt-chat-note' data-wt='chat-offline'>
          Not connected right now. What you write stays here until you are.
        </p>
      )}
      <form
        className='wt-chat-form'
        onSubmit={(event) => {
          event.preventDefault();
          if (!composing.current && text.trim() && chat.send(text)) write('');
        }}
      >
        <Field
          ref={field}
          tone={ground}
          data-wt='message'
          aria-label='Message'
          aria-describedby={connected ? undefined : note}
          placeholder='Write to the room…'
          value={text}
          maxLength={MAX_TEXT}
          autoComplete='off'
          enterKeyHint='send'
          onChange={(event) => write(event.currentTarget.value)}
          onKeyDown={(event) => {
            composing.current = event.key === 'Enter' && isComposing(event);
          }}
          onKeyUp={() => {
            composing.current = false;
          }}
        />
        {/* A press on it leaves the keyboard where it is: a phone's would go away between two messages. */}
        <button type='submit' data-wt='send' aria-label='Send' className='wt-chat-send' onMouseDown={(event) => event.preventDefault()}>
          <Icon name='send' />
        </button>
      </form>
    </>
  );
}

type ChatThreadProps = {
  chat: ChatDesk;
  ground: 'paper' | 'dark';
  /** Nothing lies over it. */
  onShow: boolean;
  field?: Ref<HTMLInputElement>;
};

/** The messages and the field under them, on paper (the popover) or on night (a phone, under the film). */
function ChatThread({ chat, ground, onShow, field }: ChatThreadProps) {
  const { lines, connected, earlierGone } = useSyncExternalStore(chat.subscribe, chat.getSnapshot, chat.getSnapshot);
  useLook(chat, onShow);
  const { ref, onScroll, below, toEnd } = useFollow(lines);
  return (
    <div className='wt-chat' data-ground={ground}>
      <div className='wt-chat-box'>
        {/* A log: what is added is read out, politely, and only that. */}
        <div ref={ref} role='log' aria-label='Messages' aria-live='polite' aria-relevant='additions' tabIndex={0} className='wt-chat-list' data-wt='chat-list' onScroll={onScroll}>
          <div className='wt-chat-lines'>
            {earlierGone && <p className='wt-chat-news'>Earlier messages aren’t kept</p>}
            {!earlierGone && lines.length === 0 && <p className='wt-chat-news'>Nobody has written yet</p>}
            {lines.map((line) => (isNews(line) ? <NewsRow key={line.id} news={line.news} /> : <MessageRow key={`${line.from}:${line.id}`} message={line} />))}
          </div>
        </div>
        {below > 0 && (
          <Button variant='ink' size='sm' cap icon='chev' data-wt='chat-below' className='wt-chat-below' onClick={toEnd}>
            {below === 1 ? '1 new message' : `${below} new messages`}
          </Button>
        )}
      </div>
      <Composer chat={chat} connected={connected} ground={ground} field={field} />
    </div>
  );
}

export { ChatThread };
