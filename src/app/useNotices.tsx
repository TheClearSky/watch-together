import { useEffect, useState } from "react";
import type { Workspace } from "@theclearsky/easy-folder-management-ui";
import { tabId } from "@theclearsky/easy-folder-management-ui";
import type { RoomSession, RoomSnapshot } from "@theclearsky/easy-peer-room";
import type { VideoDocument } from "../library/videoWorkspace";
import { SettledButton } from "../requests/SettledButton";
import { filmLabel } from "../start/filmLabel";
import type { RoomFeatures } from "./useRoomFeatures";
import { toaster } from "./toaster";

/** The room's own news (a new owner, say) is worth more than a glance. */
const ROOM_NEWS_MS = 12_000;

function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.round(bytes / 1e3)} KB`;
}

type NoticeInput = {
  room: RoomSession | null;
  roomSnapshot: RoomSnapshot | null;
  features: RoomFeatures;
  workspace: Workspace<VideoDocument>;
  /** The share on screen, if any: its own notice is not needed. */
  watchingShare: string | null;
};

/** What the app says in passing: the room's news, a new share, a copy (asked, saved), an ask for control. */
function useNotices({ room, roomSnapshot, features, workspace, watchingShare }: NoticeInput) {
  const { shares, downloads, shareSnapshot } = features;

  // Said once, here: the room need not keep it.
  const news = roomSnapshot?.notice ?? null;
  useEffect(() => {
    if (!news) return;
    toaster.show({ message: news, timeoutMs: ROOM_NEWS_MS });
    room?.dismissNotice();
  }, [news, room]);

  // A new share in the room. Its notice goes away once you are watching it
  // (from anywhere) or the share ends.
  const [shareToasts] = useState(() => new Map<string, number>());
  useEffect(() => {
    for (const view of shareSnapshot.shares) {
      if (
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
  }, [shareSnapshot.shares, shareToasts, workspace, watchingShare]);
  useEffect(() => {
    if (!downloads) return;
    downloads.onRequest = (transfer) =>
      toaster.show({
        message: `${transfer.peerName} wants a copy of “${transfer.name}” (${formatSize(transfer.size)})`,
        action: { label: "Allow", run: () => downloads.accept(transfer.id) },
        timeoutMs: 60_000,
      });
    downloads.onSaved = (transfer) =>
      toaster.show({
        message: `Saved “${transfer.name}” to your library`,
        action: transfer.fileId
          ? {
              label: "Open",
              run: () => void workspace.openFile(transfer.fileId!),
            }
          : undefined,
      });
    return () => {
      downloads.onRequest = null;
      downloads.onSaved = null;
    };
  }, [downloads, workspace]);
  useEffect(() => {
    if (!shares) return;
    // One notice per open request, with both answers; it goes away when the
    // request closes any other way (answered in the room panel, withdrawn,
    // expired, the asker left).
    const toasts = new Map<string, number>();
    const key = (shareId: string, memberId: string) => `${shareId}:${memberId}`;
    shares.onControlRequest = (shareId, memberId, name) => {
      const id = toaster.show({
        message: (
          <span className="wt-notice-ask">
            <span>{name} asks to control your shared video</span>
            <SettledButton
              place={key(shareId, memberId)}
              variant="act"
              data-wt="control-no"
              className="wt-foot-act"
              onClick={() => shares.denyControl(shareId, memberId)}
            >
              No
            </SettledButton>
          </span>
        ),
        action: {
          label: "Allow",
          run: () => shares.grantControl(shareId, memberId),
        },
        timeoutMs: 45_000,
      });
      toasts.set(key(shareId, memberId), id);
    };
    shares.onControlRequestClosed = (shareId, memberId) => {
      const id = toasts.get(key(shareId, memberId));
      if (id === undefined) return;
      toasts.delete(key(shareId, memberId));
      toaster.dismiss(id);
    };
    return () => {
      shares.onControlRequest = null;
      shares.onControlRequestClosed = null;
    };
  }, [shares]);
}

export { useNotices };
