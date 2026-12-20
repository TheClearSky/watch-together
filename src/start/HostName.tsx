import { Stamp } from '../ui';
import { EditInPlace } from './EditInPlace';
import type { ProfileState } from './useProfile';

/** Your stamp, your name (edited in place) and NEW FACE, as they are printed in a card's kicker line. */
function HostName({ profile, owner = false }: { profile: ProfileState; owner?: boolean }) {
  return (
    <span className="st-who">
      <Stamp name={profile.name} seed={profile.avatar} owner={owner} />
      <EditInPlace label="Your name" value={profile.name} onChange={profile.setName} hook="name" tour="your-name" input={{ maxLength: 40 }} />
      <span className="st-dot" aria-hidden="true">
        ·
      </span>
      <button type="button" className="st-face" data-wt="new-face" onClick={profile.newFace}>
        New face
      </button>
    </span>
  );
}

export { HostName };
