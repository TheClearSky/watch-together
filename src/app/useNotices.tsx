import { useEffect, useState } from "react";
import type { Workspace } from "@theclearsky/easy-folder-management-ui";
import { tabId } from "@theclearsky/easy-folder-management-ui";
import type { RoomSession, RoomSnapshot } from "@theclearsky/easy-peer-room";
import type { VideoDocument } from "../library/videoWorkspace";
import { filmLabel } from "../start/filmLabel";
import type { RoomFeatures } from "./useRoomFeatures";
import { toaster } from "./toaster";

/** The room's own news (a new owner, say) is worth more than a glance. */
const ROOM_NEWS_MS = 12_000;

type NoticeInput = {
  room: RoomSession | null;
  roomSnapshot: RoomSnapshot | null;
  features: RoomFeatures;
  workspace: Workspace<VideoDocument>;
  /** The share on screen, if any: its own notice is not needed. */
  watchingShare: string | null;
};

/** What the app says in passing: the room's news, a new share. */
function useNotices({ room, roomSnapshot, features, workspace, watchingShare }: NoticeInput) {
  const { shareSnapshot } = features;

  // Said once, here: the room need not keep it.
  const news = roomSnapshot?.notice ?? null;
  useEffect(() => {
    if (!news) return;
    toaster.show({ message: news, timeoutMs: ROOM_NEWS_MS });
    room?.dismissNotice();
  }, [news, room]);

  // A new share in the room. Its notice goes away once you are watching it
  // (from anywhere) or the share ends.
  // (The first word of one can come just before I am let in: not at the door.)
  const inRoom = roomSnapshot?.status.kind === "in-room";
  const [shareToasts] = useState(() => new Map<string, number>());
  useEffect(() => {
    for (const view of shareSnapshot.shares) {
      if (
        !inRoom ||
        shareToasts.has(view.shareId) ||
        view.ended ||
        view.shareId === watchingShare
      )
        continue;
      const id = toaster.show({
        message: `${view.sharerName} is showing “${filmLabel(view.title).title}”`,
        action: {
          label: "Watch",
          run: () => void workspace.openTab(tabId("share", view.shareId)),
        },
      });
      shareToasts.set(view.shareId, id);
    }
    for (const [shareId, id] of shareToasts) {
      const view = shareSnapshot.shares.find(
        (share) => share.shareId === shareId,
      );
      if (shareId === watchingShare || !view || view.ended) toaster.dismiss(id);
    }
  }, [shareSnapshot.shares, shareToasts, workspace, watchingShare, inRoom]);
}

export { useNotices };
