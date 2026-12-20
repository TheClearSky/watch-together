/**
 * The app's one room session: identity loaded once, the current room kept
 * across reloads (per browser tab, sessionStorage), the display name kept
 * across visits (localStorage).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  createEphemeralIdentity,
  createNostrBus,
  createRescueFactory,
  createTrysteroTransport,
  loadIdentity,
  netModeFromUrl,
  rescueConfigFromUrl,
  RoomSession,
} from '@theclearsky/easy-peer-room';
import type { RoomSnapshot } from '@theclearsky/easy-peer-room';
import { useRoomSnapshot } from '@theclearsky/easy-peer-room/react';
import { debugLog } from '../debuglog/log';
import { randomAvatar } from '../social/Avatar';
import { friendlyName } from '../social/names';
import { isString, readPreference, writePreference } from '../storage';
import { NO_NEWS, watchDoor, withDoorNews } from './doorWatch';
import { identityStore, relaySettings, ROOM_NAMESPACE, tabStorage } from './peerConfig';

const isAvatar = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 65535;

/** My name: remembered; on a first visit a friendly one is picked (and kept). */
function savedName(): string {
  const name = readPreference('displayName', '', isString);
  if (name.trim()) return name;
  const fresh = friendlyName();
  writePreference('displayName', fresh);
  return fresh;
}

function rememberName(name: string) {
  writePreference('displayName', name.trim().slice(0, 40));
}

/** My avatar seed: remembered; a random face on a first visit (and kept). */
function savedAvatar(): number {
  const avatar = readPreference<number | null>('avatar', null, (value): value is number | null => value === null || isAvatar(value));
  if (avatar !== null) return avatar;
  const fresh = randomAvatar();
  writePreference('avatar', fresh);
  return fresh;
}

function rememberAvatar(avatar: number) {
  if (isAvatar(avatar)) writePreference('avatar', avatar);
}

let door: ReturnType<typeof watchDoor> | null = null;
let sessionPromise: Promise<RoomSession> | null = null;

/** The session, created on first use (the identity load is async). */
function getRoomSession(): Promise<RoomSession> {
  sessionPromise ??= loadIdentity(identityStore())
    // Never leave the page without a session (Start would stay disabled
    // forever): any failure falls back to a key for this page only.
    .catch((error: unknown) => {
      console.warn('[watch-together] identity load failed:', error);
      return createEphemeralIdentity();
    })
    .then((identity) => {
    door = watchDoor(createNostrBus({ namespace: ROOM_NAMESPACE }), identity.memberId);
    const session = new RoomSession({
      identity,
      // Debug params in the page URL (?net=, ?link=, …) stay an app choice.
      join: createTrysteroTransport({ namespace: ROOM_NAMESPACE, net: () => netModeFromUrl() }),
      name: savedName(),
      avatar: savedAvatar(),
      storage: tabStorage,
      turnServers: relaySettings.relayServers,
      namespace: ROOM_NAMESPACE,
      logger: debugLog,
      // Feature D: the Nostr-relay message fallback for peers with no direct
      // WebRTC path (join/approve, chat, presence, "My copy" sync).
      joinBus: door.join,
      // 2026-12-12: build a DIRECT link for members reachable only over the
      // bus (IPv6, port prediction, the birthday trick) — the library's directlink.
      rescue: createRescueFactory({ config: rescueConfigFromUrl(), logger: debugLog }),
    });
    passOnHeard(session, door);
    void session.resume();
    return session;
  });
  return sessionPromise;
}

/** Tells the door when one more person has heard my knock. */
function passOnHeard(session: RoomSession, watched: ReturnType<typeof watchDoor>) {
  let heard = 0;
  session.subscribe(() => {
    const { status } = session.getSnapshot();
    const now = status.kind === 'waiting' ? status.heard : 0;
    if (now > heard) watched.answered();
    heard = now;
  });
}

const never = () => () => {};

function useRoom(): { session: RoomSession | null; snapshot: RoomSnapshot | null } {
  const [session, setSession] = useState<RoomSession | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getRoomSession().then((created) => {
      if (!cancelled) setSession(created);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const snapshot = useRoomSnapshot(session);
  // (The door is watched from the moment there is a session.)
  const watched = session ? door : null;
  const news = useSyncExternalStore(watched?.subscribe ?? never, () => watched?.getSnapshot() ?? NO_NEWS);
  return { session, snapshot: useMemo(() => snapshot && withDoorNews(snapshot, news), [snapshot, news]) };
}

export { getRoomSession, rememberAvatar, rememberName, savedAvatar, savedName, useRoom };
