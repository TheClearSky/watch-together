import type { Ref } from 'react';
import { Button, Icon, Kicker, Numeral, Paper, Title } from '../ui';
import stageDrawing from './stage.svg';

const LINES = [
  "Pick a film. Its title is printed on tonight's card.",
  'Copy the invitation. Friends knock, you let them in.',
  'The film plays from your computer. Nothing is uploaded.',
  'Everyone sees the same moment, kept in sync.',
  'Hand someone the remote, and take it back any time.',
  'Own the same file? Play your own copy in full quality.',
];

/** Below the fold: the stage, the evening in six lines, the way back up, the small print. */
function HowItGoes({ ref, onBackToCard }: { ref?: Ref<HTMLElement>; onBackToCard(): void }) {
  return (
    <section ref={ref} className="st-below" aria-labelledby="start-how" tabIndex={-1}>
      <div className="st-w">
        <Kicker as="h2" id="start-how">
          How the evening goes
        </Kicker>
        <div className="st-stagerow">
          <figure className="st-fig" data-slot="start-stage">
            <img src={stageDrawing} width={360} height={202} loading="lazy" decoding="async" alt="The stage: a small cinema showing tonight's film" />
            <figcaption>
              <Kicker as="span">The stage</Kicker>
            </figcaption>
          </figure>
          <ol className="st-deck">
            {LINES.map((line, index) => (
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
          <a className="wt-act-dark" href="https://github.com/TheClearSky/watch-together" target="_blank" rel="noreferrer">
            Source <Icon name="ext" size={14} />
          </a>
          <a className="wt-act-dark" href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`} target="_blank" rel="noreferrer">
            Licences
          </a>
          <a className="wt-act-dark" href={`${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`} target="_blank" rel="noreferrer">
            Subtitle renderer notices
          </a>
        </nav>
      </div>
    </section>
  );
}

export { HowItGoes };
