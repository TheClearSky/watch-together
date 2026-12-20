import { Button, Kicker, Numeral, Paper, Stamp } from '../ui';
import { DoorCard } from '../join/DoorCard';
import { roomTitle } from '../join/roomTitle';
import { InviteShare } from '../social/InviteShare';

type Person = { id: string; name: string; seed: number; owner: boolean };
type FrontShare = { shareId: string; title: string; sharerName: string; sharerSeed: number };

type InRoomCardProps = {
  code: string;
  link: string;
  myName: string | undefined;
  people: readonly Person[];
  shares: readonly FrontShare[];
  onWatch(shareId: string): void;
  onNotice(message: string): void;
};

const NAMES_SHOWN = 6;

/** The front page while you are in a room: who is here, the invitation, what is being shown. */
function InRoomCard({ code, link, myName, people, shares, onWatch, onNotice }: InRoomCardProps) {
  const more = people.length - NAMES_SHOWN;
  return (
    <>
      <DoorCard
        kicker={`You’re in the room · ${code}`}
        title={roomTitle(code)}
        aside={
          <>
            <Numeral size="t7">{people.length}</Numeral>
            <Kicker as="span">Here</Kicker>
          </>
        }
      >
        <ul className="st-people" aria-label="People here">
          {people.slice(0, NAMES_SHOWN).map((person) => (
            <li key={person.id}>
              <Stamp name={person.name} seed={person.seed} owner={person.owner} />
              <span className="st-person">{person.name}</span>
            </li>
          ))}
          {more > 0 && <li className="st-person">+{more}</li>}
        </ul>
        <p>{people.length === 1 ? 'Just you so far — invite your people:' : `${people.length} here. Invite more:`}</p>
        <p className="st-soft pointer-fine:hidden">Keep this page open — the room lives in the browsers of the people in it.</p>
      </DoorCard>
      <div className="st-invite">
        <InviteShare code={code} link={link} from={myName} onNotice={onNotice} />
      </div>
      {shares.length > 0 && (
        <section className="st-showing" aria-labelledby="front-showing">
          <Kicker as="h2" id="front-showing">
            Now showing
          </Kicker>
          <ul>
            {shares.map((share) => (
              <Paper as="li" body="slip" key={share.shareId} className="st-show">
                <Stamp name={share.sharerName} seed={share.sharerSeed} />
                <span className="st-show-w">
                  <span className="st-mini-t">{share.title}</span>
                  <span className="st-soft">shared by {share.sharerName}</span>
                </span>
                <Button variant="ink" size="sm" iconAfter="chevr" data-wt="watch" onClick={() => onWatch(share.shareId)}>
                  Watch
                </Button>
              </Paper>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export { InRoomCard };
export type { FrontShare };
