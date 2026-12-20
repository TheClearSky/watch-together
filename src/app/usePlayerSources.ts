import { useEffect, useRef, useState } from "react";
import type { FileLibrary, LibraryTree, Workspace } from "@theclearsky/easy-folder-management-ui";
import { childrenOf, isOpenableFile, parseTabId, tabId } from "@theclearsky/easy-folder-management-ui";
import type { OpenedFiles } from "../library/openedFiles";
import { videoPolicy } from "../library/videoWorkspace";
import type { VideoDocument } from "../library/videoWorkspace";
import { parseSubtitleText, sidecarsFor } from "../media/subtitleText";
import type { SubtitleTrackInput } from "../player/VideoPlayer";
import { toaster } from "./toaster";
import type { RoomFeatures } from "./useRoomFeatures";

/** A player tab's source: what it plays, how it resumes, what it is called. */
type PlayerSource = {
  tabId: string;
  file: File;
  resumeKey: string;
  title: string;
  onNext?: () => void;
  /** What `onNext` leads to. */
  nextName?: string;
  subtitles?: SubtitleTrackInput[];
};

type PlayerSourcesInput = {
  activeTabId: string | null;
  tree: LibraryTree;
  video: VideoDocument | null;
  library: FileLibrary;
  workspace: Workspace<VideoDocument>;
  openedFiles: OpenedFiles;
  features: RoomFeatures;
  inRoom: boolean;
  /** Where "Start a room" leads when you share without one. */
  goToTicket: () => void;
};

/** Which players exist and what each plays: the open tab, plus every tab I share. */
function usePlayerSources({
  activeTabId, tree, video, library, workspace, openedFiles, features, inRoom, goToTicket,
}: PlayerSourcesInput) {
  const { shares, shareSnapshot } = features;
  const active = activeTabId ? parseTabId(activeTabId) : null;
  const [subtitles, setSubtitles] = useState<SubtitleTrackInput[]>([]);
  /** Players' elements by tab (sharing captures them). */
  const elements = useRef(new Map<string, HTMLVideoElement | null>());
  /** What a SHARED tab plays — kept even while another tab is shown (Q8). */
  const [sharedSources, setSharedSources] = useState<
    ReadonlyMap<string, PlayerSource>
  >(new Map());

  const latestSources = useRef<readonly PlayerSource[]>([]);

  // Sidecar subtitles next to a folder video (ep01.srt, ep01.en.vtt…).
  useEffect(() => {
    setSubtitles([]);
    if (!video) return;
    const node = tree.nodes[video.fileId];
    if (!node) return;
    const siblings = childrenOf(tree, node.parentId ?? tree.rootId).map(
      (id) => tree.nodes[id],
    );
    const names = sidecarsFor(
      node.name,
      siblings.map((sibling) => sibling.name),
    );
    let cancelled = false;
    // One unreadable subtitle file must not hide the others (the review's
    // UI-12): keep what loaded, say which failed.
    const wanted = siblings.filter((sibling) => names.includes(sibling.name));
    void Promise.allSettled(
      wanted.map(async (sibling) => ({
        id: sibling.id,
        label: sibling.name,
        cues: parseSubtitleText(
          await (await library.getFile(sibling.id)).text(),
        ),
      })),
    ).then((results) => {
      if (cancelled) return;
      const tracks = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      setSubtitles(tracks.filter((track) => track.cues.length > 0));
      const failed = results.flatMap((result, index) =>
        result.status === "rejected" ? [wanted[index].name] : [],
      );
      if (failed.length > 0)
        toaster.show({
          message: `Couldn’t read the subtitles in ${failed.map((name) => `“${name}”`).join(", ")}.`,
        });
    });
    return () => {
      cancelled = true;
    };
  }, [video, tree, library]);

  /** The next openable file in the same folder, by name. */
  const nextFileId = (() => {
    if (!video) return null;
    const node = tree.nodes[video.fileId];
    if (!node) return null;
    const siblings = childrenOf(tree, node.parentId ?? tree.rootId)
      .map((id) => tree.nodes[id])
      .filter((sibling) => isOpenableFile(sibling, videoPolicy));
    const index = siblings.findIndex((sibling) => sibling.id === node.id);
    return siblings[index + 1]?.id ?? null;
  })();

  const openedEntry =
    active?.kind === "opened" ? openedFiles.get(active.key) : undefined;

  // ── sharing ───────────────────────────────────────────────────────────
  const shareOf = (tabIdValue: string) =>
    shareSnapshot.mine.find((share) => share.tabId === tabIdValue) ?? null;

  // My shares' sources follow the tabs they live in; a share that ended
  // releases its source.
  useEffect(() => {
    setSharedSources((current) => {
      const live = new Set(shareSnapshot.mine.map((share) => share.tabId));
      if ([...current.keys()].every((key) => live.has(key))) return current;
      return new Map([...current].filter(([key]) => live.has(key)));
    });
  }, [shareSnapshot.mine]);

  /** Shows a tab's film to the room. Null: it is not shown, and a notice has said why. */
  const startSharing = (source: PlayerSource): string | null => {
    if (!shares) return null;
    if (!inRoom) {
      toaster.show({
        message: "Create or join a room first, then share.",
        action: { label: "Start a room", run: goToTicket },
      });
      return null;
    }
    const shareId = shares.startShare({
      tabId: source.tabId,
      title: source.title,
      element: elements.current.get(source.tabId) ?? null,
      file: source.file,
    });
    if (!shareId) {
      toaster.show({ message: "The room’s owner has not let you show films here." });
      return null;
    }
    setSharedSources((current) => new Map(current).set(source.tabId, source));
    return shareId;
  };

  /** The share goes on in another tab, with everybody who watches it. */
  const moveShare = (shareId: string, toTabId: string) => {
    shares?.retargetShare(shareId, toTabId);
    // A player that is up already does not report its element again.
    const element = elements.current.get(toTabId);
    const source = latestSources.current.find((one) => one.tabId === toTabId);
    if (element && source) shares?.updateSource(shareId, element, source.file, source.title);
  };

  /** Next file in a SHARED tab: the share moves with it (same viewers). */
  const goNext = (fromTabId: string, nextId: string) => {
    const share = shareOf(fromTabId);
    void workspace.openFile(nextId).then(() => share && moveShare(share.shareId, tabId("file", nextId)));
  };

  // The active tab's player source.
  let activeSource: PlayerSource | null = null;
  if (activeTabId && active?.kind === "file" && video) {
    activeSource = {
      tabId: activeTabId,
      file: video.file,
      resumeKey: video.path,
      title: tree.nodes[video.fileId]?.name ?? "Video",
      onNext: nextFileId ? () => goNext(activeTabId, nextFileId) : undefined,
      nextName: nextFileId ? tree.nodes[nextFileId]?.name : undefined,
      subtitles,
    };
  } else if (activeTabId && active?.kind === "opened" && openedEntry?.file) {
    activeSource = {
      tabId: activeTabId,
      file: openedEntry.file,
      resumeKey: `opened:${openedEntry.name}:${openedEntry.size}`,
      title: openedEntry.name,
    };
  }
  // Every player that must exist: the active one, plus every tab I share —
  // a shared tab keeps playing for everyone while I look at another (Q8).
  const playerSources: PlayerSource[] = [];
  if (activeSource) {
    // Coming back to a tab I share: keep ITS File object — a freshly loaded
    // one would reload the video (and restart it for everyone watching).
    const shared = sharedSources.get(activeSource.tabId);
    playerSources.push(
      shared
        ? { ...activeSource, file: shared.file, resumeKey: shared.resumeKey }
        : activeSource,
    );
  }
  for (const [key, source] of sharedSources)
    if (key !== activeSource?.tabId) playerSources.push(source);
  latestSources.current = playerSources;

  // A share that moved into the tab on screen: its player stays, too, when
  // another tab is shown.
  const adopted = activeSource && shareOf(activeSource.tabId) && !sharedSources.has(activeSource.tabId) ? activeSource : null;
  useEffect(() => {
    if (adopted) setSharedSources((current) => new Map(current).set(adopted.tabId, adopted));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each tab
  }, [adopted?.tabId]);

  return { activeSource, playerSources, openedEntry, elements, shareOf, startSharing, moveShare };
}

export { usePlayerSources };
export type { PlayerSource };
