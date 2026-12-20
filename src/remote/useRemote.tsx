import { useEffect, useMemo, useRef } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { toaster } from '../app/toaster';
import { remoteAsk } from '../requests/kinds';
import type { Line } from '../requests/line';
import type { Ask } from '../requests/model';
import type { ShareController, ShareSnapshot } from '../share/shareController';
import { avatarSeed } from '../social/Avatar';
import { RemoteAsk } from './RemoteAsk';
import type { RemoteFacts } from './remoteModel';
import { cameBack, givenLine, remoteLine } from './remoteModel';

type RemoteInput = {
  room: RoomSession | null;
  roomSnapshot: RoomSnapshot | null;
  shares: ShareController | null;
  snapshot: ShareSnapshot;
  /** Somebody else's film that is on screen. */
  watching: string | null;
  /** The tab on screen (a film of mine is shown from its tab). */
  activeTabId: string | null;
};

/** The remote: who asks me for it, where I stand with theirs, and the button in the bar. */
function useRemote({ room, roomSnapshot, shares, snapshot, watching, activeTabId }: RemoteInput) {
  const me = room?.me ?? null;

  const asks = useMemo<Ask[]>(
    () =>
      snapshot.mine.flatMap((share) =>
        share.controlRequests.map((request) => remoteAsk(share.shareId, request, avatarSeed(room?.avatarOf(request.memberId), request.memberId))),
      ),
    [snapshot.mine, room],
  );

  const factsOf = (shareId: string): RemoteFacts | null => {
    const view = shares?.view(shareId);
    if (!room || !view || view.ended) return null;
    return {
      shareId,
      sharer: view.sharerName,
      lost: view.lost,
      holder: view.controller === null || view.controller === me ? null : room.nameOf(view.controller),
      mine: view.controller === me,
      askedAt: snapshot.controlPending.get(shareId) ?? null,
      end: snapshot.controlEnds.get(shareId) ?? null,
    };
  };

  const lines: Line[] = [];
  if (shares) {
    // What I asked for goes on while I look at something else; that I have a
    // remote only matters in front of its film.
    for (const { shareId } of snapshot.shares) {
      const facts = factsOf(shareId);
      if (facts === null || (shareId !== watching && facts.askedAt === null && facts.end === null)) continue;
      const line = remoteLine(facts, {
        ask: () => shares.requestControl(shareId),
        cancel: () => shares.cancelControlRequest(shareId),
        forget: () => shares.clearControlNote(shareId),
      });
      if (line) lines.push({ ...line, underFilm: shareId === watching });
    }
    for (const share of snapshot.mine) {
      if (share.controller === null || !room) continue;
      const here = roomSnapshot?.online.has(share.controller) ?? false;
      if (here && share.tabId !== activeTabId) continue;
      const line = givenLine(share.shareId, { name: room.nameOf(share.controller), here }, () => shares.grantControl(share.shareId, null));
      lines.push({ ...line, underFilm: share.tabId === activeTabId });
    }
  }

  // A holder who left, or could not be reached for a while, has lost the
  // remote without anybody pressing anything: say so.
  const held = useRef(new Map<string, { id: string; name: string }>());
  useEffect(() => {
    const members = roomSnapshot?.room?.members;
    if (!room || !members) return held.current.clear();
    for (const share of snapshot.mine) {
      const before = held.current.get(share.shareId);
      if (before && share.controller === null) {
        const left = !(before.id in members);
        if (left || !roomSnapshot.online.has(before.id)) toaster.show({ message: cameBack(before.name, left) });
      }
      if (share.controller === null) held.current.delete(share.shareId);
      else if (share.controller in members) held.current.set(share.shareId, { id: share.controller, name: room.nameOf(share.controller) });
    }
  }, [snapshot.mine, room, roomSnapshot]);

  const watched = watching === null ? null : factsOf(watching);
  const button =
    watched && shares ? (
      <RemoteAsk facts={watched} onAsk={() => shares.requestControl(watched.shareId)} onCancel={() => shares.cancelControlRequest(watched.shareId)} />
    ) : null;

  /** Under my name in the room: that I have the remote, and who can take it back. */
  const told = lines.find((line) => line.hook === 'has-control');
  return { asks, lines, button, note: told ? `${told.strong} ${told.text}` : null };
}

export { useRemote };
