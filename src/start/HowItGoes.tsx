import type { Ref } from 'react';
import { Button, Icon, Kicker, Numeral, Paper, Title } from '../ui';
import { ABOUT_LINKS, EVENING } from './about';
import { StageFigure } from './StageFigure';

/** Below the fold: the stage, the evening in six lines, the way back up, the small print. */
function HowItGoes({ ref, onBackToCard }: { ref?: Ref<HTMLElement>; onBackToCard(): void }) {
  return (
    <section ref={ref} className="st-below" aria-labelledby="start-how" tabIndex={-1}>
      <div className="st-w">
        <Kicker as="h2" id="start-how">
          How the evening goes
        </Kicker>
        <div className="st-stagerow">
          <StageFigure />
          <ol className="st-deck">
            {EVENING.map((line, index) => (
              <Paper as="li" body="slip" key={line} className="st-line">
                <Numeral size="t6">{index + 1}</Numeral>
                <p>{line}</p>
              </Paper>
            ))}
          </ol>
        </div>
        <div className="st-curtain">
          <Title as="p" size="t6">
            The house lights are down.
          </Title>
          <Button variant="act-dark" iconAfter="chevr" onClick={onBackToCard}>
            Back to tonight's card
          </Button>
        </div>
        <nav aria-label="About" className="st-links">
          {ABOUT_LINKS.map(({ label, href, away }) => (
            <a key={label} className="wt-act-dark" href={href} target="_blank" rel="noreferrer">
              {label} {away && <Icon name="ext" size={14} />}
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
}

export { HowItGoes };
