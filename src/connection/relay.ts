/** The app's relay server: the form, and what the room uses. */
import { checkRelay } from '@theclearsky/easy-peer-room';
import { hideFromLog } from '../debuglog/log';
import { relaySettings, relayUse } from '../room/peerConfig';
import { createRelayForm } from './relayDraft';

const relayForm = createRelayForm({ settings: relaySettings, check: (setting) => checkRelay(setting) });

// What is typed here is never read out of the debug log.
hideFromLog(() => {
  const inUse = relayUse.getSnapshot();
  return [...relayForm.secrets(), ...(inUse ? [inUse.username, inUse.credential] : [])];
});

export { relayForm, relayUse };
