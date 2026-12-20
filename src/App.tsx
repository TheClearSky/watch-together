import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams } from "react-router";
import {
  canLinkFolders,
  parseTabId,
  pathOf,
  pickFolder,
  tabId,
} from "@theclearsky/easy-folder-management-ui";
import { useWorkspace } from "@theclearsky/easy-folder-management-ui/react";
import {
  accessChoice,
  confirmChoice,
  EmptyState,
  FolderThemeProvider,
  TabStrip,
  Toaster,
  unlinkChoice,
  unlinkProgressView,
  useChoiceDialog,
} from "@theclearsky/easy-folder-management-ui/ui";
import "@theclearsky/easy-folder-management-ui/styles.css";
import { toaster } from "./app/toaster";
import { useNotices } from "./app/useNotices";
import type { PlayerSource } from "./app/usePlayerSources";
import { usePlayerSources } from "./app/usePlayerSources";
import { useRoomFeatures } from "./app/useRoomFeatures";
import { droppedVideos } from "./library/openedFiles";
import { LibraryPane } from "./library/LibraryPane";
import { createVideoWorkspace } from "./library/videoWorkspace";
import { VideoPlayer } from "./player/VideoPlayer";
import { rememberAvatar, rememberName } from "./room/useRoom";
import { avatarSeed } from "./social/Avatar";
import { stageTheme } from "./theme/stageTheme";
import { Welcome } from "./welcome/Welcome";
import { ConnectionSettings } from "./room/ConnectionSettings";
import { RoomPanel } from "./room/RoomPanel";
import { ChatSection, SharesSection } from "./room/RoomSections";
import { ShareTab } from "./share/ShareTab";
import { TransferRow } from "./transfer/TransferRow";
import { canShare, normalizeRoomCode } from "@theclearsky/easy-peer-room";
import { useWakeLock } from "./room/useWakeLock";
import { isTouchDevice } from "./player/fullscreen";
import { TutorialsButton } from "./tutorials/TutorialsButton";
import { useRoom } from "./room/useRoom";
import { isNumber, readPreference, writePreference } from "./storage";

const TOOLBAR_BUTTON =
  "flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-[13px] whitespace-nowrap text-primary-white hover:bg-secondary-dark-gray aria-pressed:bg-primary-dark-gray disabled:cursor-default disabled:opacity-40 pointer-coarse:px-3 pointer-coarse:py-2 pointer-coarse:text-[15px]";

/** Below this width the library is a drawer over the content. */
const NARROW_QUERY = "(max-width: 767px)";

function useMediaQuery(query: string): boolean {
  const subscribe = (listener: () => void) => {
    const list = matchMedia(query);
    list.addEventListener("change", listener);
    return () => list.removeEventListener("change", listener);
  };
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false,
  );
}

function App() {
  const { code: linkCode } = useParams();
  const { session: room, snapshot: roomSnapshot } = useRoom();
  // An invite link's code, shown on the Welcome ticket as "You're invited".
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [roomPanelOpen, setRoomPanelOpen] = useState(false);
  // ONE library + workspace for the app's lifetime (useState, never useMemo).
  const [app] = useState(createVideoWorkspace);
  const { library, openVideo, openedFiles, prompts } = app;
  // Every library question (unlink keep/remove, deletes, link mode) goes
  // through one accessible dialog — never window.confirm.
  const dialog = useChoiceDialog();
  prompts.chooseUnlink = (plan) => dialog.ask(unlinkChoice(plan));
  prompts.confirm = async (request) =>
    (await dialog.ask(confirmChoice(request))) === "confirm";
  const { workspace, snapshot } = useWorkspace(() => app.workspace);
  const video = useSyncExternalStore(
    openVideo.subscribe,
    openVideo.getSnapshot,
  );
  useSyncExternalStore(openedFiles.subscribe, openedFiles.getVersion);
  const narrow = useMediaQuery(NARROW_QUERY);
  const [sidebarWanted, setSidebarWanted] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [volume, setVolume] = useState(() =>
    readPreference("volume", 0.8, isNumber),
  );
  const [muted, setMuted] = useState(false);
  const [dragging, setDragging] = useState(false);

  const features = useRoomFeatures(room, library, app.workspace);
  const { shares, chat, downloads, subtitleRelay, transfers, shareSnapshot, chatSnapshot } = features;

  const tree = snapshot.library.tree;
  const activeTabId = snapshot.tabs.active;
  const active = snapshot.tabs.active ? parseTabId(snapshot.tabs.active) : null;
  const linked =
    snapshot.library.mode.kind === "folder" ||
    snapshot.library.mode.kind === "reconnect";
  const roomStatus = roomSnapshot?.status.kind ?? "idle";
  // Phones: keep the screen on while in (or joining) a room — a locked
  // screen suspends the page and the room disappears for everyone else.
  useWakeLock(
    (roomStatus === "in-room" || roomStatus === "waiting") && isTouchDevice(),
  );
  const requestCount = roomSnapshot?.requests.length ?? 0;
  // Leaving a room (status back to idle) closes the room panel/drawer.
  useEffect(() => {
    if (roomStatus === "idle") setRoomPanelOpen(false);
  }, [roomStatus]);

  // An invite link (#/room/<code>) opens the Join dialog with the code filled
  // in — unless you are already in that room (a reload resumes it).
  useEffect(() => {
    const code = linkCode ? normalizeRoomCode(linkCode) : null;
    if (!code || !roomSnapshot) return;
    if (roomSnapshot.code === code && roomSnapshot.status.kind !== "idle")
      return;
    setInviteCode(code);
    void workspace.openTab("welcome:");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link, when the session is ready
  }, [linkCode, roomSnapshot === null]);

  // One click each: the Welcome ticket hands over the (prefilled, editable)
  // name, face and room code.
  const createRoom = async (
    profile: { name: string; avatar: number },
    code: string,
  ) => {
    if (!room) throw new Error("still getting ready, try again in a moment");
    rememberName(profile.name);
    rememberAvatar(profile.avatar);
    await room.rename(profile.name, profile.avatar);
    await room.create(code);
  };
  const joinRoom = async (
    profile: { name: string; avatar: number },
    code: string,
  ) => {
    if (!room) throw new Error("still getting ready, try again in a moment");
    rememberName(profile.name);
    rememberAvatar(profile.avatar);
    setInviteCode(null);
    await room.rename(profile.name, profile.avatar);
    await room.join(code);
  };
  /** Rooms start on the Welcome page's ticket. */
  const goToTicket = () => {
    void workspace.openTab("welcome:");
    if (narrow) setDrawerOpen(false);
  };
  const sidebarVisible = narrow ? drawerOpen : sidebarWanted;

  // A remembered opened file lives while its tab is open or reopenable;
  // anything else is forgotten once both stores have loaded.
  useEffect(() => {
    let cancelled = false;
    void Promise.all([workspace.boot(), openedFiles.whenReady()]).then(() => {
      if (cancelled) return;
      const { order, closed } = workspace.getSnapshot().tabs;
      const keep = new Set(
        [...order, ...closed]
          .map((id) => parseTabId(id))
          .filter((p) => p?.kind === "opened")
          .map((p) => p!.key),
      );
      for (const id of openedFiles.ids())
        if (!keep.has(id)) void openedFiles.forget(id);
    });
    return () => {
      cancelled = true;
    };
  }, [workspace, openedFiles]);

  const openIds = async (ids: string[]) => {
    for (const id of ids) await workspace.openTab(tabId("opened", id));
    if (narrow) setDrawerOpen(false);
  };

  // Both pickers need the click's user activation: call them FIRST.
  const openVideoFile = () => void openedFiles.pick().then(openIds);
  const linkFolder = async () => {
    // Read-only or read & write? (The owner: "even that should ask, when
    // clicking link folder".) The picker then runs from the dialog button's
    // click, which still counts as the user's gesture.
    const access = await dialog.ask(accessChoice());
    if (access === "cancel") return;
    try {
      const handle = await pickFolder({ access, id: "watch-together-videos" });
      if (!handle) return;
      await workspace.link(handle, { access });
      if (narrow) setDrawerOpen(true);
    } catch (error) {
      toaster.show({
        message: String(error instanceof Error ? error.message : error),
      });
    }
  };

  const unlinkFolder = () => {
    void workspace
      .unlink({
        onProgress: (progress) =>
          dialog.showProgress(
            unlinkProgressView(progress, () => workspace.cancelUnlink()),
          ),
      })
      .finally(() => dialog.showProgress(null));
  };

  const changeVolume = (next: number, nextMuted: boolean) => {
    setVolume(next);
    setMuted(nextMuted);
    writePreference("volume", next);
  };

  const { activeSource, playerSources, openedEntry, elements, shareOf, startSharing } = usePlayerSources({
    activeTabId,
    tree,
    video,
    library,
    workspace,
    openedFiles,
    features,
    inRoom: roomStatus === "in-room",
    goToTicket,
  });
  useNotices({
    roomSnapshot,
    features,
    workspace,
    watchingShare: active?.kind === "share" ? active.key : null,
    openRoomPanel: () => setRoomPanelOpen(true),
  });

  const shareControls = (source: PlayerSource) => {
    const share = shareOf(source.tabId);
    if (share) {
      return (
        <span className="flex items-center gap-1">
          <span data-wt="sharing" className="rounded bg-wax px-1.5 py-0.5 text-[11px] text-white pointer-coarse:text-[13px]">
            📡 Sharing
            {share.streamViewers > 0 ? ` · ${share.streamViewers}` : ""}
          </span>
          <button
            type="button"
            data-wt="share-stop"
            aria-label="Stop sharing"
            className="h-9 cursor-pointer rounded px-2 text-[13px] hover:bg-white/10 pointer-coarse:h-11"
            onClick={() => shares?.stopShare(share.shareId)}
          >
            ■
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        data-wt="share"
        aria-label="Share with the room"
        title={
          roomStatus === "in-room"
            ? "Share this video with the room"
            : "Create or join a room to share"
        }
        className="h-9 cursor-pointer rounded px-2 text-[13px] whitespace-nowrap hover:bg-white/10 pointer-coarse:h-11 pointer-coarse:text-[15px]"
        onClick={() => startSharing(source)}
      >
        📡<span className="max-sm:hidden"> Share</span>
      </button>
    );
  };

  const renderPlayer = (source: PlayerSource) => (
    <VideoPlayer
      key={source.tabId}
      file={source.file}
      resumeKey={source.resumeKey}
      active={source.tabId === activeTabId}
      volume={volume}
      muted={muted}
      onVolumeChange={changeVolume}
      subtitles={source.subtitles}
      onNext={source.onNext}
      extraControls={shareControls(source)}
      onElement={(element) => {
        elements.current.set(source.tabId, element);
        const share = shareOf(source.tabId);
        if (share && element)
          shares?.updateSource(
            share.shareId,
            element,
            source.file,
            source.title,
          );
      }}
      onSubtitles={(payload) =>
        subtitleRelay?.setTabSubtitles(source.tabId, payload)
      }
    />
  );

  const welcome = (
    <Welcome
      session={room}
      snapshot={roomSnapshot}
      inviteCode={roomStatus === "idle" ? inviteCode : null}
      onDismissInvite={() => setInviteCode(null)}
      onCreate={(profile, code) => createRoom(profile, code)}
      onJoin={(profile, code) => joinRoom(profile, code)}
      onOpenRoom={() => setRoomPanelOpen(true)}
      onOpenConnection={() => setConnectionOpen(true)}
      shares={shareSnapshot.shares
        .filter((share) => !share.ended)
        .map((share) => ({
          shareId: share.shareId,
          title: share.title,
          sharerName: share.sharerName,
          sharerSeed: avatarSeed(room?.avatarOf(share.sharer), share.sharer),
        }))}
      onWatch={(shareId) => void workspace.openTab(tabId("share", shareId))}
      onOpenVideo={openVideoFile}
      onLinkFolder={() => void linkFolder()}
      canLinkFolders={canLinkFolders()}
      recent={snapshot.recentFiles
        .filter((id) => tree.nodes[id])
        .map((id) => ({
          id,
          name: tree.nodes[id].name,
          detail: pathOf(tree, id).slice(0, -1).join("/"),
        }))}
      onOpenRecent={(id) => void workspace.openFile(id)}
      onNotice={(message) => toaster.show({ message })}
    />
  );

  // Tutorials offered for where you are (never started on their own — D4).
  const tutorialContext = {
    page:
      active?.kind === "welcome"
        ? "welcome"
        : activeSource
          ? "video"
          : active?.kind === "share"
            ? "share"
            : "empty",
    inRoom: roomStatus === "in-room",
    isOwner:
      !!roomSnapshot?.room &&
      roomSnapshot.room.owner === roomSnapshot.me.memberId,
    canShare:
      !!roomSnapshot?.room &&
      canShare(roomSnapshot.room, roomSnapshot.me.memberId),
    hasFolder: linked,
    narrow,
  } as const;

  let content;
  if (active?.kind === "welcome") content = welcome;
  else if (activeSource)
    content = null; // rendered by the player list below
  else if (active?.kind === "share" && shares) {
    content = (
      <ShareTab
        key={active.key}
        shareId={active.key}
        shares={shares}
        library={library}
        openedFiles={openedFiles}
        volume={volume}
        muted={muted}
        onVolumeChange={changeVolume}
        remoteSubtitles={subtitleRelay?.subtitlesFor(active.key) ?? null}
        onRequestSubtitles={() => subtitleRelay?.request(active.key)}
        extraControls={
          downloads && (
            <span className="flex items-center gap-1">
              {transfers
                .filter(
                  (transfer) =>
                    transfer.direction === "in" &&
                    transfer.shareId === active.key,
                )
                .slice(-1)
                .map((transfer) => (
                  <TransferRow
                    key={transfer.id}
                    transfer={transfer}
                    downloads={downloads}
                    compact
                  />
                ))}
              <button
                type="button"
                data-wt="save-copy"
                aria-label="Save a copy"
                title={
                  downloads.canSave()
                    ? linked
                      ? "Save a copy of this video into your linked folder"
                      : "Save a copy of this video in this browser (then on to your device if you like)"
                    : "Your library is not available right now"
                }
                disabled={
                  !downloads.canSave() ||
                  transfers.some(
                    (transfer) =>
                      transfer.direction === "in" &&
                      transfer.shareId === active.key &&
                      (transfer.status === "asking" ||
                        transfer.status === "transferring"),
                  )
                }
                className="cursor-pointer rounded px-3 py-1.5 text-[13px] whitespace-nowrap hover:bg-white/10 disabled:cursor-default disabled:opacity-40 pointer-coarse:py-2.5 pointer-coarse:text-[15px]"
                onClick={() => void downloads.request(active.key)}
              >
                ⬇<span className="max-sm:hidden"> Save a copy</span>
              </button>
            </span>
          )
        }
      />
    );
  } else if (active?.kind === "opened") {
    content = (
      <EmptyState
        icon="🎞"
        title={
          openedEntry
            ? `“${openedEntry.name}” needs to be opened again`
            : "This video is gone"
        }
        rows={
          openedEntry
            ? [
                {
                  label: "Open it again",
                  hint: openedEntry.handle ? "one click" : "pick the file",
                  onClick: () => void openedFiles.reopen(openedEntry.id),
                },
              ]
            : []
        }
      />
    );
  } else if (snapshot.openFailure) {
    content = (
      <EmptyState
        icon="⚠"
        title={`${snapshot.openFailure.name}: ${snapshot.openFailure.detail}`}
        rows={[]}
      />
    );
  } else {
    content = (
      <EmptyState
        icon="▶"
        rows={[
          {
            label: "Open a video file",
            hint: "any browser",
            onClick: openVideoFile,
          },
          {
            label: "Open Welcome",
            hint: "rooms, recent videos",
            onClick: () => void workspace.openTab("welcome:"),
          },
        ]}
      />
    );
  }

  const sidebar = (
    <LibraryPane
      snapshot={snapshot}
      workspace={workspace}
      library={library}
      narrow={narrow}
      onOpenVideo={openVideoFile}
      onLinkFolder={() => void linkFolder()}
      onUnlinkFolder={unlinkFolder}
      onCloseDrawer={() => setDrawerOpen(false)}
    />
  );

  return (
    <FolderThemeProvider theme={stageTheme}>
      <Toaster store={toaster}>
        <div
          className="flex h-dvh flex-col"
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) {
              event.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={(event) => {
            if (event.currentTarget === event.target) setDragging(false);
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            setDragging(false);
            void droppedVideos(event.dataTransfer).then(async (items) => {
              if (items.length === 0) {
                toaster.show({ message: "Only video files can be opened." });
                return;
              }
              await openIds(await openedFiles.add(items));
            });
          }}
        >
          <header className="flex flex-none items-center gap-1 border-b border-secondary-dark-gray bg-secondary-black px-2 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] sm:gap-2 sm:px-3">
            <button
              type="button"
              className={TOOLBAR_BUTTON}
              data-wt="library"
              aria-pressed={sidebarVisible}
              aria-label="Library"
              onClick={() =>
                narrow
                  ? setDrawerOpen((open) => !open)
                  : setSidebarWanted((open) => !open)
              }
            >
              ☰<span className="max-sm:hidden">Library</span>
            </button>
            <button
              type="button"
              className={TOOLBAR_BUTTON}
              data-wt="welcome"
              aria-pressed={snapshot.tabs.active === "welcome:"}
              aria-label="Welcome"
              onClick={() => void workspace.openTab("welcome:")}
            >
              🏠<span className="max-sm:hidden">Welcome</span>
            </button>
            <button
              type="button"
              className={TOOLBAR_BUTTON}
              data-wt="open-video"
              aria-label="Open a video file"
              onClick={openVideoFile}
            >
              🎞<span className="max-sm:hidden">Open</span>
            </button>
            <span className="min-w-0 flex-1 truncate px-1 text-[13px] text-primary-light-gray max-sm:hidden">
              {snapshot.activeFileName ?? openedEntry?.name ?? ""}
            </span>
            <span className="flex-1 sm:hidden" />
            <button
              type="button"
              className={`${TOOLBAR_BUTTON} relative`}
              data-wt="room"
              aria-pressed={roomPanelOpen}
              aria-label={
                roomStatus === "in-room"
                  ? `Room ${roomSnapshot?.code}, ${roomSnapshot?.online.size} here`
                  : "Room"
              }
              disabled={!room}
              onClick={() => {
                if (roomStatus === "idle") goToTicket();
                else setRoomPanelOpen((open) => !open);
              }}
            >
              {roomStatus === "in-room" ? (
                <>
                  <span className="text-status-completed">●</span>
                  <span className="max-w-36 truncate max-sm:hidden">
                    {roomSnapshot?.code}
                  </span>
                  <span className="text-primary-light-gray">
                    · {roomSnapshot?.online.size}
                  </span>
                </>
              ) : roomStatus === "waiting" || roomStatus === "connecting" ? (
                <>
                  ⏳<span className="max-sm:hidden">Joining…</span>
                </>
              ) : (
                <>
                  ◎<span className="max-sm:hidden">Room</span>
                </>
              )}
              {requestCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-status-warning px-1 text-[11px] font-bold text-black">
                  {requestCount}
                </span>
              ) : (
                chatSnapshot.unread > 0 &&
                !roomPanelOpen && (
                  <span
                    data-wt="unread"
                    aria-label={`${chatSnapshot.unread} unread messages`}
                    className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-primary-black"
                  >
                    {chatSnapshot.unread}
                  </span>
                )
              )}
            </button>
            <TutorialsButton context={tutorialContext} />
          </header>

          <div className="relative flex min-h-0 flex-1">
            {!narrow && sidebarVisible && sidebar}
            {narrow && drawerOpen && (
              <div
                className="absolute inset-0 z-50 flex"
                role="dialog"
                aria-label="Library"
              >
                {sidebar}
                <button
                  type="button"
                  data-wt="library-close"
                  aria-label="Close library"
                  className="flex-1 cursor-default bg-black/50"
                  onClick={() => setDrawerOpen(false)}
                />
              </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col">
              <TabStrip
                order={snapshot.tabs.order}
                active={snapshot.tabs.active}
                preview={snapshot.tabs.preview}
                label={(id) => {
                  const parsed = parseTabId(id);
                  if (parsed?.kind === "share") {
                    const view = shares?.view(parsed.key);
                    return view
                      ? `${view.title} — ${view.sharerName}`
                      : "Shared video";
                  }
                  return workspace.label(id);
                }}
                status={(id) => {
                  if (workspace.isTabMissing(id)) return "missing";
                  const parsed = parseTabId(id);
                  if (parsed?.kind === "share") {
                    const view = shares?.view(parsed.key);
                    return !view || view.ended
                      ? "ended"
                      : view.lost
                        ? "loading"
                        : "ok";
                  }
                  return parsed?.kind === "opened" &&
                    !openedFiles.get(parsed.key)?.file
                    ? "ended"
                    : "ok";
                }}
                renderIcon={(id) => {
                  const kind = parseTabId(id)?.kind;
                  if (shareOf(id)) return "📡";
                  return kind === "opened"
                    ? "🎞"
                    : kind === "share"
                      ? "🔗"
                      : null;
                }}
                onActivate={(id) => void workspace.activateTab(id)}
                onClose={(ids) => {
                  // Closing a tab I share stops the share.
                  for (const id of ids) {
                    const share = shareOf(id);
                    if (share) shares?.stopShare(share.shareId);
                  }
                  void workspace.closeTabs(ids);
                }}
                onReorder={(id, toIndex) => workspace.reorderTab(id, toIndex)}
                onPromote={(id) => workspace.promoteTab(id)}
                onCloseOthers={(id) => void workspace.closeOtherTabs(id)}
                onCloseRight={(id) => void workspace.closeTabsToTheRight(id)}
                onCloseAll={() => void workspace.closeAllTabs()}
                onReopen={() => void workspace.reopenClosedTab()}
                panelId="content"
              />
              <div
                id="content"
                data-wt="content"
                role="tabpanel"
                className="relative min-h-0 flex-1"
              >
                {content}
                {playerSources.map((source) => (
                  <div
                    key={source.tabId}
                    className="absolute inset-0"
                    hidden={source.tabId !== activeTabId}
                  >
                    {renderPlayer(source)}
                  </div>
                ))}
              </div>
            </div>

            {roomPanelOpen && room && roomSnapshot && (
              <div className={narrow ? "absolute inset-0 z-50 flex" : "flex"}>
                <RoomPanel
                  session={room}
                  snapshot={roomSnapshot}
                  onClose={() => setRoomPanelOpen(false)}
                  sharing={
                    shares && (
                      <SharesSection
                        shares={shares}
                        downloads={downloads}
                        nameOf={(memberId) => room.nameOf(memberId)}
                        onWatch={(shareId) => {
                          void workspace.openTab(tabId("share", shareId));
                          if (narrow) setRoomPanelOpen(false);
                        }}
                        onGoToTab={(tabIdValue) => {
                          void workspace.activateTab(tabIdValue);
                          if (narrow) setRoomPanelOpen(false);
                        }}
                      />
                    )
                  }
                  chat={
                    chat && (
                      <ChatSection
                        chat={chat}
                        seedOf={(id) => avatarSeed(room?.avatarOf(id), id)}
                      />
                    )
                  }
                  onOpenConnection={() => setConnectionOpen(true)}
                  confirmOwner={async (name) =>
                    (await dialog.ask({
                      title: `Make ${name} the owner?`,
                      body: "You lose the owner controls (letting people in, removing people) unless they hand them back.",
                      choices: [
                        { id: "confirm", label: "Make owner", tone: "danger" },
                        { id: "cancel", label: "Cancel", tone: "neutral" },
                      ],
                    })) === "confirm"
                  }
                  confirmRemove={async (name) =>
                    (await dialog.ask({
                      title: `Remove ${name} from the room?`,
                      body: "They are disconnected and can’t ask to join this room again.",
                      choices: [
                        { id: "confirm", label: "Remove", tone: "danger" },
                        { id: "cancel", label: "Cancel", tone: "neutral" },
                      ],
                    })) === "confirm"
                  }
                />
              </div>
            )}

            {dragging && (
              <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/15 text-[18px]">
                Drop videos to open them
              </div>
            )}
          </div>
        </div>
        {dialog.element}
        {connectionOpen && (
          <ConnectionSettings
            inRoom={roomStatus === "in-room"}
            onClose={() => setConnectionOpen(false)}
          />
        )}
      </Toaster>
    </FolderThemeProvider>
  );
}

export { App };
