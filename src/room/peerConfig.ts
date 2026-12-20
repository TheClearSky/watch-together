/**
 * How watch-together configures @theclearsky/easy-peer-room. Every name here
 * is what the app used before the room moved into the library, so existing
 * rooms, stored identities, saved TURN servers and older clients still meet:
 *
 *   namespace         `watch-together` → Trystero app id `watch-together-v1`,
 *                     room ids / passwords / bus topics as before
 *   identity          IndexedDB `watch-together.identity`
 *   current room      sessionStorage `watch-together.room`
 *   TURN server       localStorage `watch-together.relay`
 */
import { createIndexedDbStore, createLocalPreferences, createRelaySettings, createSessionRoomStorage } from '@theclearsky/easy-peer-room';
import { createRelayUse } from '../connection/relayUse';

const ROOM_NAMESPACE = 'watch-together';

const identityStore = () => createIndexedDbStore(`${ROOM_NAMESPACE}.identity`);

const tabStorage = createSessionRoomStorage(`${ROOM_NAMESPACE}.room`);

/** The user's own TURN server (the Connection page), and the one the room is using. */
const relaySettings = createRelaySettings(createLocalPreferences(ROOM_NAMESPACE));
const relayUse = createRelayUse(relaySettings);

export { identityStore, relaySettings, relayUse, ROOM_NAMESPACE, tabStorage };
