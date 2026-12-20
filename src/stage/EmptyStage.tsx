import type { ReactNode } from 'react';
import { filmLabel } from '../start/filmLabel';
import '../start/start.css';
import './empty-stage.css';
import { Button, Kicker, Paper, Stamp, Title } from '../ui';

type FrontShare = { shareId: string; title: string; sharerName: string; sharerSeed: number };

type EmptyStageFacts = {
  /** I opened this room, or it was handed to me. */
  owner: boolean;
  /** Its owner's name. */
  ownerName: string;
  /** Who shows a film I am not watching. */
  sharers: readonly string[];
  /** A film of mine that is showing behind this page, by its file name. */
  mine: string | null;
};

/** What a room with no film on screen says to each of the people in it. */
function emptyStageWords({ owner, ownerName, sharers, mine }: EmptyStageFacts): { kicker: string; title: string; body: string } {
  if (mine !== null) return { kicker: 'Your film is still showing', title: filmLabel(mine).title, body: 'It stays on for the others while you are here.' };
  if (sharers.length > 0)
    return {
      kicker: 'Now showing',
      title: sharers.length === 1 ? `${sharers[0]} is showing a film` : `${sharers.length} films are showing`,
      body: 'It plays here as they play it.',
    };
  if (owner) return { kicker: 'The room is open', title: 'Nothing is on yet', body: 'The film you pick opens paused, and the room sees it. Nothing is uploaded.' };
  return { kicker: 'You’re in', title: `${ownerName} hasn’t picked a film yet`, body: 'It shows up here when they do.' };
}

type EmptyStageProps = EmptyStageFacts & {
  shares: readonly FrontShare[];
  onWatch(shareId: string): void;
  /** Back to the film I am showing. */
  onBack(): void;
  /** The owner's pick goes to the room; anybody else's opens for themselves first. */
  onPick(): void;
  /** A film is on its way to the stage. */
  busy: boolean;
  /** Where a picked film has got to. */
  film: ReactNode;
  invitation: ReactNode;
  recent: ReactNode;
};

/** A room with no film on screen: what is on, the way to one, and the invitation. */
function EmptyStage({ shares, onWatch, onBack, onPick, busy, film, invitation, recent, ...facts }: EmptyStageProps) {
  const words = emptyStageWords(facts);
  return (
    <div className="st-page wt-empty">
      <section aria-label="The room" data-tour="ticket" data-state="in-room" className="st-w wt-empty-in">
        <div className="wt-empty-pick">
          <Kicker tone="dark">{words.kicker}</Kicker>
          <Title as="h1" size="t6" className="wt-empty-t">
            {words.title}
          </Title>
          <p>{words.body}</p>
          {shares.length > 0 && (
            <ul className="wt-empty-shows" aria-label="Now showing">
              {shares.map((share) => (
                <Paper as="li" body="slip" key={share.shareId} className="st-show">
                  <Stamp name={share.sharerName} seed={share.sharerSeed} />
                  <span className="st-show-w">
                    <span className="st-mini-t">{filmLabel(share.title).title}</span>
                    <span className="st-soft">shown by {share.sharerName}</span>
                  </span>
                  <Button variant="ink" size="sm" iconAfter="chevr" data-wt="watch" onClick={() => onWatch(share.shareId)}>
                    Watch
                  </Button>
                </Paper>
              ))}
            </ul>
          )}
          <p className="wt-empty-acts">
            {facts.mine !== null && (
              <Button variant="gold" data-wt="back-to-film" onClick={onBack}>
                Back to the film
              </Button>
            )}
            <Button
              variant={facts.owner && facts.mine === null && shares.length === 0 ? 'gold' : 'dark'}
              icon="projector"
              data-tour="open-file"
              data-wt={facts.owner ? 'show-film' : 'pick-film'}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={onPick}
            >
              {facts.owner ? 'Pick a film to show the room' : 'Open a film of your own…'}
            </Button>
          </p>
          {film}
        </div>
        <div className="wt-empty-invite">{invitation}</div>
        {recent}
        <p className="wt-empty-keep">Keep this page open: the room lives in the browsers of the people in it.</p>
      </section>
    </div>
  );
}

export { EmptyStage, emptyStageWords };
export type { FrontShare };
