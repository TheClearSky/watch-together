import type { ReactNode } from 'react';
import { Kicker, Paper, Title } from '../ui';

type DoorCardProps = {
  kicker: ReactNode;
  title: string;
  /** Printed large on the right: a numeral and its kicker. */
  aside?: ReactNode;
  children: ReactNode;
};

/** The paper card every step at a room's door is printed on. Its title takes the keyboard when a step goes. */
function DoorCard({ kicker, title, aside, children }: DoorCardProps) {
  return (
    <Paper as="section" rules className="st-hero st-door" aria-labelledby="door-title">
      <Kicker className="st-k">{kicker}</Kicker>
      <div className="st-titlebox">
        <Title as="h1" size="t7" print id="door-title" className="st-title" key={title} tabIndex={-1}>
          {title}
        </Title>
      </div>
      {aside && <div className="st-num">{aside}</div>}
      <div className="st-body">{children}</div>
    </Paper>
  );
}

export { DoorCard };
