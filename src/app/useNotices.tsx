import { useEffect, useState } from "react";
import type { Workspace } from "@theclearsky/easy-folder-management-ui";
import { tabId } from "@theclearsky/easy-folder-management-ui";
import type { RoomSnapshot } from "@theclearsky/easy-peer-room";
import type { VideoDocument } from "../library/videoWorkspace";
import type { RoomFeatures } from "./useRoomFeatures";
import { toaster } from "./toaster";

function formatSize(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.round(bytes / 1e3)} KB`;
}

type NoticeInput = {
  roomSnapshot: RoomSnapshot | null;
  features: RoomFeatures;
  workspace: Workspace<VideoDocument>;
  /** The share on screen, if any: its own notice is not needed. */
  watchingShare: string | null;
  openRoomPanel: () => void;
};

/** The four notices: a knock, a new share, a copy (asked, saved), an ask for control. */
function useNotices({ roomSnapshot, features, workspace, watchingShare, openRoomPanel }: NoticeInput) {
  const { shares, downloads, shareSnapshot } = features;

  // Someone asks to join: tell approvers wherever they are in the app — and
  // take the toast away the moment the request is decided (by anyone) or
  // withdrawn, so a stale toast never sits over the room panel.
  const [requestToasts] = useState(() => new Map<string, number>());
  useEffect(() => {
    const pending = new Set(
      (roomSnapshot?.requests ?? []).map((request) => request.memberId),
    );
    for (const request of roomSnapshot?.requests ?? []) {
      if (requestToasts.has(request.memberId)) continue;
      const id = toaster.show({
        message: `🔔 ${request.name} wants to join the room`,
        action: { label: "Review", run: openRoomPanel },
        timeoutMs: 60_000,
      });
      requestToasts.set(request.memberId, id);
    }
    for (const [memberId, id] of requestToasts) {
      if (pending.has(memberId)) continue;
      toaster.dismiss(id);
      requestToasts.delete(memberId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openRoomPanel only runs on the toast's click
  }, [roomSnapshot?.requests, requestToasts]);

  // Toasts: a new share in the room; someone asking me for control. A share's
  // toast goes away once you are watching it (from anywhere — the toast, the
  // room panel, the Welcome page) or the share ends.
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
        message: `📡 ${view.sharerName} is sharing “${view.title}”`,
        action: {
          label: "Watch",
          run: () => void workspace.openTab(tabId("share", view.shareId)),
        },
        timeoutMs: 15_000,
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
        message: `⬇ ${transfer.peerName} wants a copy of “${transfer.name}” (${formatSize(transfer.size)})`,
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
    // One toast per open request, with both answers; it goes away when the
    // request closes any other way (answered in the room panel, withdrawn,
    // expired, the asker left) — the review's SYNC-10.
    const toasts = new Map<string, number>();
    const key = (shareId: string, memberId: string) => `${shareId}:${memberId}`;
    shares.onControlRequest = (shareId, memberId, name) => {
      const id = toaster.show({
        message: (
          <span className="flex flex-wrap items-center gap-x-2">
            <span>✋ {name} asks to control your shared video</span>
            <button
              type="button"
              data-wt="control-no"
              className="cursor-pointer rounded px-2 py-0.5 text-[12px] underline-offset-2 hover:underline"
              onClick={() => shares.denyControl(shareId, memberId)}
            >
              No
            </button>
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
