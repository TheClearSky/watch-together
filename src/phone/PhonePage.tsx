import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Kicker } from '../ui';
import './phone.css';

type PhonePageProps = { name: 'room' | 'invite'; label: string; children: ReactNode };

/** A page of its own over a phone's stage. The band and the row of pages stay under it. */
function PhonePage({ name, label, children }: PhonePageProps) {
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    page.current?.scrollTo(0, 0); // (not returned: in some browsers it answers with a promise)
  }, [name]);
  return (
    <section ref={page} className='wt-leaf' data-wt='phone-page' data-page={name} aria-label={label} tabIndex={-1}>
      {children}
    </section>
  );
}

/** Its head, on night: what the page is, and one thing to know. */
function PageHead({ title, aside }: { title: string; aside: string }) {
  return (
    <header className='wt-leaf-h'>
      <Kicker as='h2' tone='dark'>
        {title}
      </Kicker>
      <Kicker as='span' tone='dark' className='wt-leaf-aside'>
        {aside}
      </Kicker>
    </header>
  );
}

export { PageHead, PhonePage };
