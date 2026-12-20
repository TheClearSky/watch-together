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
  unlinkChoice,
  unlinkProgressView,
  useChoiceDialog,
} from "@theclearsky/easy-folder-management-ui/ui";
import "@theclearsky/easy-folder-management-ui/styles.css";
import { shellMode } from "./app/shellMode";
import { toaster } from "./app/toaster";
import { useMediaQuery } from "./app/useMediaQuery";
import { useNotices } from "./app/useNotices";
import type { PlayerSource } from "./app/usePlayerSources";
import { usePlayerSources } from "./app/usePlayerSources";
import { useRoomFeatures } from "./app/useRoomFeatures";
import { droppedVideos } from "./library/openedFiles";
import { LibraryPane } from "./library/LibraryPane";
import { createVideoWorkspace } from "./library/videoWorkspace";
import { ShowControls } from "./player/ShowControls";
import { VideoPlayer } from "./player/VideoPlayer";
import { rememberAvatar, rememberName } from "./room/useRoom";
import { avatarSeed } from "./social/Avatar";
import { stageTheme } from "./theme/stageTheme";
import { StartPage } from "./start/StartPage";
import { ConnectionSettings } from "./room/ConnectionSettings";
import { useRequests } from "./requests/useRequests";
import { RoomPanel } from "./room/RoomPanel";
import { ChatSection, SharesSection } from "./room/RoomSections";
import { ShareTab } from "./share/ShareTab";
import { InviteShare } from "./social/InviteShare";
import type { BandView } from "./stage/Band";
import { bandWords, lineOfNames } from "./stage/bandModel";
import type { FilmActions } from "./stage/FilmMenu";
import { MoreSheet } from "./stage/MoreSheet";
import type { MoreItem } from "./stage/MoreSheet";
import { Stage } from "./stage/Stage";
import { POPOVER, useStage } from "./stage/useStage";
import { Button, Icon, popovers } from "./ui";
import { TransferRow } from "./transfer/TransferRow";
import { canShare, normalizeRoomCode } from "@theclearsky/easy-peer-room";
import { useWakeLock } from "./room/useWakeLock";
import { isTouchDevice } from "./player/fullscreen";
import type { TutorialContext } from "./tutorials/context";
import { useRoom } from "./room/useRoom";
import { isNumber, readPreference, writePreference } from "./storage";

/** A phone's width. */
const NARROW_QUERY = "(max-width: 767px)";

/** A second click within this long is still the same double click: a sheet
 *  that closed on the first would let the second one land on the film. */
const DOUBLE_CLICK_MS = 260;

function App() {
  const { code: linkCode } = useParams();
  const { session: room, snapshot: roomSnapshot } = useRoom();
  // An invite link's code, shown on the start page as "You're invited". Read
  // at once, not when the room is ready: a guest would see the host's card
  // first, and lose what they had started to type when it changed.
  const [inviteCode, setInviteCode] = useState<string | null>(() =>
    linkCode ? normalizeRoomCode(linkCode) : null,
  );
  const [connectionOpen, setConnectionOpen] = useState(false);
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
  const [volume, setVolume] = useState(() =>
    readPreference("volume", 0.8, isNumber),
  );
  const [muted, setMuted] = useState(false);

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
  const inRoom = roomStatus === "in-room";

  // An invite link (#/room/<code>) opens the Join dialog with the code filled
  // in — unless you are already in that room (a reload resumes it).
  useEffect(() => {
    const code = linkCode ? normalizeRoomCode(linkCode) : null;
    if (!code || !roomSnapshot) return;
    if (roomSnapshot.code === code && roomSnapshot.status.kind !== "idle") {
      setInviteCode(null);
      return;
    }
    setInviteCode(code);
    void workspace.openTab("welcome:");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link, when the session is ready
  }, [linkCode, roomSnapshot === null]);

  // One click each: the start page hands over the (prefilled, editable)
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
  /** Rooms start on the start page's card. */
  const goToTicket = () => void workspace.openTab("welcome:");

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
    stage.closeSheet();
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
      stage.openSheet("library");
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
    inRoom,
    goToTicket,
  });

  // ── the stage: which page is up, and what its band says ───────────────
  const page: TutorialContext["page"] = activeSource
    ? "video"
    : active?.kind === "share" && shares
      ? "share"
      : (active === null || active.kind === "welcome") && !snapshot.openFailure
        ? "welcome"
        : "empty";
  const filmOpen = active !== null && active.kind !== "welcome";
  const mode = shellMode({ room: roomStatus, invited: inviteCode !== null, filmOpen });
  const hasBand = mode === "stage" || mode === "solo";
  const stage = useStage({
    filmKey: page === "video" || page === "share" ? activeTabId : null,
    band: hasBand,
  });
  // Leaving a room (status back to idle) closes its sheet.
  const { sheet, closeSheet } = stage;
  useEffect(() => {
    if (roomStatus === "idle" && sheet === "room") closeSheet();
  }, [roomStatus, sheet, closeSheet]);
  /** A film was picked in the library sheet: show it. */
  const closeSheetSoon = () => window.setTimeout(closeSheet, DOUBLE_CLICK_MS);
  /** For every player: its part in the fold. */
  const onStage = (id: string) => ({
    onChromeChange: (visible: boolean) => stage.onChrome(id, visible),
    keepChrome: stage.keepChrome,
    // The whole window's content, not the stage alone: the folder library
    // opens its menus at the end of the body.
    fullscreenTarget: document.body,
    subtitleLift: stage.subtitleLift,
  });
  useNotices({
    room,
    roomSnapshot,
    features,
    workspace,
    watchingShare: active?.kind === "share" ? active.key : null,
  });
  const requests = useRequests({
    session: room,
    snapshot: roomSnapshot,
    onSettled: (message) => toaster.show({ message }),
  });

  const shareControls = (source: PlayerSource) => {
    const share = shareOf(source.tabId);
    return (
      <ShowControls
        viewers={share ? share.streamViewers : null}
        inRoom={inRoom}
        onShow={() => startSharing(source)}
        onStop={() => share && shares?.stopShare(share.shareId)}
      />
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
      barSlots={{ left: shareControls(source) }}
      {...onStage(source.tabId)}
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
    <StartPage
      session={room}
      snapshot={roomSnapshot}
      inviteCode={roomStatus === "idle" ? inviteCode : null}
      onDismissInvite={() => setInviteCode(null)}
      onPickFilm={openVideoFile}
      onWatchAlone={openVideoFile}
      onStartRoom={(profile, code) => createRoom(profile, code)}
      onJoin={(profile, code) => joinRoom(profile, code)}
      onOpenRoom={() => stage.openSheet("room")}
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
  const tutorialContext: TutorialContext = {
    page,
    inRoom,
    isOwner:
      !!roomSnapshot?.room &&
      roomSnapshot.room.owner === roomSnapshot.me.memberId,
    canShare:
      !!roomSnapshot?.room &&
      canShare(roomSnapshot.room, roomSnapshot.me.memberId),
    hasFolder: linked,
    narrow,
  };

  /** My copy of the film on screen, if it is someone else's. */
  const copyBusy = (shareId: string) =>
    transfers.some(
      (transfer) =>
        transfer.direction === "in" &&
        transfer.shareId === shareId &&
        (transfer.status === "asking" || transfer.status === "transferring"),
    );
  const saveCopy =
    active?.kind === "share" && downloads && shares?.view(active.key)?.ended === false
      ? {
          disabled: !downloads.canSave() || copyBusy(active.key),
          run: () => void downloads.request(active.key),
        }
      : undefined;

  let content;
  if (page === "welcome") content = welcome;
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
          downloads &&
          transfers
            .filter(
              (transfer) =>
                transfer.direction === "in" && transfer.shareId === active.key,
            )
            .slice(-1)
            .map((transfer) => (
              <TransferRow
                key={transfer.id}
                transfer={transfer}
                downloads={downloads}
                compact
              />
            ))
        }
        stage={onStage(activeTabId!)}
        shown={!stage.folded}
      />
    );
  } else if (active?.kind === "opened") {
    content = (
      <EmptyState
        icon={<Icon name="file" size={24} />}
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
        icon={<Icon name="info" size={24} />}
        title={`${snapshot.openFailure.name}: ${snapshot.openFailure.detail}`}
        rows={[
          { label: "Pick a film…", hint: "any browser", onClick: openVideoFile },
          { label: "Start page", hint: "rooms, recent films", onClick: goToTicket },
        ]}
      />
    );
  } else content = null; // a library file on its way

  const people = lineOfNames(
    inRoom && roomSnapshot?.room
      ? Object.values(roomSnapshot.room.members)
          .filter((member) => roomSnapshot.online.has(member.id))
          .map((member) => ({
            id: member.id,
            name: member.name,
            seed: avatarSeed(member.avatar, member.id),
            owner: roomSnapshot.room?.owner === member.id,
            me: member.id === roomSnapshot.me.memberId,
            admittedAt: member.admittedAt,
          }))
      : [],
  );
  const mine = activeTabId ? shareOf(activeTabId) : null;
  const theirs = active?.kind === "share" ? shares?.view(active.key) : undefined;
  const me = roomSnapshot?.me;
  const code = roomSnapshot?.code ?? null;
  const filmName =
    page === "welcome" || !activeTabId
      ? null
      : (theirs?.title ??
        snapshot.activeFileName ??
        openedEntry?.name ??
        workspace.label(activeTabId));
  const band: BandView | null = hasBand
    ? {
        words: bandWords({
          room: inRoom ? code : null,
          door:
            !code || inRoom || roomStatus === "idle" || roomStatus === "connecting"
              ? null
              : { state: roomStatus === "waiting" ? "waiting" : "closed", code },
          film: filmName,
          shownBy: mine ? (me?.name ?? null) : theirs && !theirs.ended ? theirs.sharerName : null,
          over: active?.kind === "share" && (theirs === undefined || theirs.ended),
          others: shareSnapshot.shares.filter((share) => !share.ended).map((share) => share.sharerName),
          mineShowing: shareSnapshot.mine.length > 0,
        }),
        roomLabel: inRoom ? `Room ${code}, ${roomSnapshot?.online.size} here` : null,
        people,
        holder: mine
          ? (mine.controller ?? me?.memberId ?? null)
          : theirs && !theirs.ended
            ? (theirs.controller ?? theirs.sharer)
            : null,
        onTakeBack: mine?.controller
          ? () => shares?.grantControl(mine.shareId, null)
          : undefined,
        knocks: requests.all.length,
        unread: chatSnapshot.unread,
        viewers: mine ? mine.streamViewers : null,
        clock: !activeTabId || page === "welcome" || page === "empty"
          ? null
          : () => {
              if (active?.kind !== "share") {
                const element = elements.current.get(activeTabId);
                return element ? { time: element.currentTime, duration: element.duration } : null;
              }
              const view = shares?.view(active.key);
              if (!shares || !view?.state || view.duration === null) return null;
              const { t, at, rate, playing } = view.state;
              const now = shares.clock(active.key).remoteNow(Date.now()) ?? at;
              return { time: playing ? t + ((now - at) / 1000) * rate : t, duration: view.duration };
            },
        aside: saveCopy && (
          <Button
            variant="act"
            icon="download"
            data-wt="save-copy"
            aria-label="Save a copy"
            className="wt-foot-act"
            title={
              downloads?.canSave()
                ? linked
                  ? "Save a copy of this video into your linked folder"
                  : "Save a copy of this video in this browser (then on to your device if you like)"
                : "Your library is not available right now"
            }
            disabled={saveCopy.disabled}
            onClick={saveCopy.run}
          >
            Save a copy
          </Button>
        ),
        alone: inRoom
          ? undefined
          : { label: roomStatus === "idle" || roomStatus === "connecting" ? "Start a room" : "Back to the door", run: goToTicket },
      }
    : null;

  // ── the films that are open ───────────────────────────────────────────
  const tabLabel = (id: string) => {
    const parsed = parseTabId(id);
    if (parsed?.kind !== "share") return workspace.label(id);
    const view = shares?.view(parsed.key);
    return view ? `${view.title} — ${view.sharerName}` : "Shared video";
  };
  const closeTabs = (ids: readonly string[]) => {
    // Closing a tab I share stops the share.
    for (const id of ids) {
      const share = shareOf(id);
      if (share) shares?.stopShare(share.shareId);
    }
    void workspace.closeTabs([...ids]);
  };
  const films: FilmActions = {
    films: snapshot.tabs.order
      .filter((id) => parseTabId(id)?.kind !== "welcome")
      .map((id) => ({
        id,
        label: tabLabel(id),
        note: shareOf(id) ? "showing" : undefined,
        active: id === activeTabId,
      })),
    onShow: (id) => void workspace.activateTab(id),
    onClose: (id) => closeTabs([id]),
    onPick: openVideoFile,
    next: activeSource?.onNext && activeSource.nextName ? { name: activeSource.nextName, run: activeSource.onNext } : undefined,
    saveCopy,
    onLibrary: () => stage.openSheet("library"),
    onStart: page === "welcome" ? undefined : goToTicket,
  };

  const libraryBody = (
    <div className="wt-nightbox wt-library">
      {snapshot.tabs.order.length > 0 && (
        <TabStrip
          order={snapshot.tabs.order}
          active={snapshot.tabs.active}
          preview={snapshot.tabs.preview}
          label={tabLabel}
          status={(id) => {
            if (workspace.isTabMissing(id)) return "missing";
            const parsed = parseTabId(id);
            if (parsed?.kind === "share") {
              const view = shares?.view(parsed.key);
              return !view || view.ended ? "ended" : view.lost ? "loading" : "ok";
            }
            return parsed?.kind === "opened" && !openedFiles.get(parsed.key)?.file
              ? "ended"
              : "ok";
          }}
          renderIcon={(id) => {
            const kind = parseTabId(id)?.kind;
            if (shareOf(id)) return <Icon name="projector" size={14} label="Showing" />;
            return kind === "opened" ? (
              <Icon name="file" size={14} />
            ) : kind === "share" ? (
              <Icon name="link" size={14} />
            ) : null;
          }}
          onActivate={(id) => {
            void workspace.activateTab(id);
            closeSheetSoon();
          }}
          onClose={closeTabs}
          onReorder={(id, toIndex) => workspace.reorderTab(id, toIndex)}
          onPromote={(id) => workspace.promoteTab(id)}
          onCloseOthers={(id) => void workspace.closeOtherTabs(id)}
          onCloseRight={(id) => void workspace.closeTabsToTheRight(id)}
          onCloseAll={() => void workspace.closeAllTabs()}
          onReopen={() => void workspace.reopenClosedTab()}
          panelId="content"
        />
      )}
      <LibraryPane
        snapshot={snapshot}
        workspace={workspace}
        library={library}
        narrow={narrow}
        onOpenVideo={openVideoFile}
        onLinkFolder={() => void linkFolder()}
        onUnlinkFolder={unlinkFolder}
        onOpened={closeSheetSoon}
      />
    </div>
  );

  /** A dialog's plain yes or no. */
  const sure = async (title: string, body: string, yes: string) =>
    (await dialog.ask({
      title,
      body,
      choices: [
        { id: "confirm", label: yes, tone: "danger" },
        { id: "cancel", label: "Cancel", tone: "neutral" },
      ],
    })) === "confirm";
  const roomBody = room && roomSnapshot && (
    <RoomPanel
      session={room}
      snapshot={roomSnapshot}
      sharing={
        shares && (
          <SharesSection
            shares={shares}
            downloads={downloads}
            nameOf={(memberId) => room.nameOf(memberId)}
            onWatch={(shareId) => {
              void workspace.openTab(tabId("share", shareId));
              closeSheet();
            }}
            onGoToTab={(tabIdValue) => {
              void workspace.activateTab(tabIdValue);
              closeSheet();
            }}
          />
        )
      }
      chat={
        chat && (
          <ChatSection
            chat={chat}
            seedOf={(id) => avatarSeed(room.avatarOf(id), id)}
          />
        )
      }
      onOpenConnection={() => setConnectionOpen(true)}
      confirmOwner={(name) =>
        sure(
          `Make ${name} the owner?`,
          "You lose the owner controls (letting people in, removing people) unless they hand them back.",
          "Make owner",
        )
      }
      confirmRemove={(name) =>
        sure(
          `Remove ${name} from the room?`,
          "They are disconnected and can’t ask to join this room again.",
          "Remove",
        )
      }
    />
  );
  const moreItems: MoreItem[] = [
    ...(roomStatus === "idle" || roomStatus === "connecting"
      ? []
      : [{ icon: "door", label: "People and the room", note: "the invitation, who may show a film, leaving", run: () => stage.openSheet("room") } as const]),
    { icon: "folder", label: "Library and open films", note: linked ? "your folder, and the films you have open" : "link a folder, and the films you have open", run: () => stage.openSheet("library") },
    { icon: "file", label: "Pick a film…", run: openVideoFile },
    ...(page === "welcome"
      ? []
      : [{ icon: "reel", label: "Start page", note: "rooms and recent films", run: () => { goToTicket(); closeSheet(); } } as const]),
    { icon: "relay", label: "Connection settings…", note: "a relay server of your own", run: () => setConnectionOpen(true) },
    { icon: "book", label: "Tutorials", run: () => { closeSheet(); popovers.open(POPOVER.tutorials); } },
  ];

  return (
    <FolderThemeProvider theme={stageTheme}>
      <Stage
        stage={stage}
        mode={mode}
        page={page}
        band={band}
        films={films}
        requests={requests}
        tutorials={tutorialContext}
        invite={
          code && roomSnapshot?.link ? (
            <div className="wt-nightbox">
              <InviteShare
                code={code}
                link={roomSnapshot.link}
                from={roomSnapshot.me.name}
                onNotice={(message) => toaster.show({ message })}
              />
            </div>
          ) : null
        }
        chat={
          chat && inRoom ? (
            <ChatSection
              chat={chat}
              seedOf={(id) => avatarSeed(room?.avatarOf(id), id)}
            />
          ) : null
        }
        sheets={{
          room: { label: "Room", heading: `${code ?? ""} · The room’s card`, body: roomBody },
          library: { label: "Library", heading: "Library · Open films", body: libraryBody },
          more: { label: "More", heading: "More", body: <MoreSheet items={moreItems} /> },
        }}
        onDropFiles={(files) =>
          void droppedVideos(files).then(async (items) => {
            if (items.length === 0) {
              toaster.show({ message: "Only video files can be opened." });
              return;
            }
            await openIds(await openedFiles.add(items));
          })
        }
        dialogs={
          <>
            {dialog.element}
            {connectionOpen && (
              <ConnectionSettings
                inRoom={inRoom}
                onClose={() => setConnectionOpen(false)}
              />
            )}
          </>
        }
      >
        <div className="wt-stage-page">{content}</div>
        {playerSources.map((source) => (
          <div
            key={source.tabId}
            className="absolute inset-0"
            hidden={source.tabId !== activeTabId}
          >
            {renderPlayer(source)}
          </div>
        ))}
      </Stage>
    </FolderThemeProvider>
  );
}

export { App };
