import { useEffect, useState, useSyncExternalStore } from "react";
import type { FileLibrary, Workspace } from "@theclearsky/easy-folder-management-ui";
import type { RoomSession } from "@theclearsky/easy-peer-room";
import type { VideoDocument } from "../library/videoWorkspace";
import { NO_CHAT } from "../chat/model";
import { RoomChat } from "../room/chat";
import { ShareController } from "../share/shareController";
import type { ShareSnapshot } from "../share/shareController";
import { SubtitleRelay } from "../share/subtitleRelay";
import { Downloads } from "../transfer/downloads";
import type { TransferView } from "../transfer/downloads";

const EMPTY_SHARES: ShareSnapshot = {
  shares: [],
  mine: [],
  streams: new Map(),
  controlPending: new Map(),
  controlEnds: new Map(),
  controlNotes: new Map(),
};
const EMPTY_TRANSFERS: readonly TransferView[] = [];
const noopSubscribe = () => () => {};

/** Everything that rides on the room session, with its live snapshots. */
function useRoomFeatures(room: RoomSession | null, library: FileLibrary, workspace: Workspace<VideoDocument>) {
  // Watching together rides on the room session: one share controller and
  // one chat per session.
  const [features, setFeatures] = useState<{
    shares: ShareController;
    chat: RoomChat;
    downloads: Downloads;
    subtitles: SubtitleRelay;
  } | null>(null);
  useEffect(() => {
    if (!room || features) return;
    const shareController = new ShareController(room);
    setFeatures({
      shares: shareController,
      chat: new RoomChat(room, shareController),
      downloads: new Downloads(room, shareController, library, workspace),
      subtitles: new SubtitleRelay(room, shareController),
    });
  }, [room, features, library, workspace]);
  const shares = features?.shares ?? null;
  const chat = features?.chat ?? null;
  const downloads = features?.downloads ?? null;
  const subtitleRelay = features?.subtitles ?? null;
  useSyncExternalStore(
    subtitleRelay?.subscribe ?? noopSubscribe,
    subtitleRelay?.getVersion ?? (() => 0),
  );
  const transfers = useSyncExternalStore(
    downloads?.subscribe ?? noopSubscribe,
    downloads?.getSnapshot ?? (() => EMPTY_TRANSFERS),
  );
  const shareSnapshot = useSyncExternalStore(
    shares?.subscribe ?? noopSubscribe,
    shares?.getSnapshot ?? (() => EMPTY_SHARES),
  );
  const chatSnapshot = useSyncExternalStore(
    chat?.subscribe ?? noopSubscribe,
    chat?.getSnapshot ?? (() => NO_CHAT),
  );
  return { shares, chat, downloads, subtitleRelay, transfers, shareSnapshot, chatSnapshot };
}

type RoomFeatures = ReturnType<typeof useRoomFeatures>;

export { useRoomFeatures };
export type { RoomFeatures };
