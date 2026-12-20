import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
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
import { cancelDialog, useBackCloses } from "./phone/back";
import type { PlayerSource } from "./app/usePlayerSources";
import { usePlayerSources } from "./app/usePlayerSources";
import { useRoomFeatures } from "./app/useRoomFeatures";
import { droppedVideos } from "./library/openedFiles";
import { deleteBody } from "./library/deleteWords";
import { LibraryPane } from "./library/LibraryPane";
import { createVideoWorkspace } from "./library/videoWorkspace";
import { ShowControls } from "./player/ShowControls";
import { VideoPlayer } from "./player/VideoPlayer";
import { getRoomSession, rememberAvatar, rememberName } from "./room/useRoom";
import { avatarSeed } from "./social/seed";
import { stageTheme } from "./theme/stageTheme";
import { StartPage } from "./start/StartPage";
import type { DoorHandle } from "./start/StartPage";
import { FilmFirstLine, filmWords } from "./start/FilmFirstLine";
import type { FilmWay } from "./start/FilmFirstLine";
import { isUnderWay } from "./start/filmFirst";
import { filmLabel } from "./start/filmLabel";
import { RecentFilms } from "./start/RecentFilms";
import { useFilmFirst } from "./start/useFilmFirst";
import type { AppFilm } from "./start/useFilmFirst";
import { useRecentRooms } from "./start/useRecentRooms";
import { useUnsavedRelay } from "./connection/useUnsavedRelay";
import type { Ask } from "./requests/model";
import { useLines } from "./requests/useLines";
import { useRequests } from "./requests/useRequests";
import { useRemote } from "./remote/useRemote";
import { leaveQuestion, stopQuestion } from "./share/consequences";
import type { Question } from "./share/consequences";
import { ShareTab } from "./share/ShareTab";
import { putOn } from "./share/showFilm";
import { checkFilm } from "./start/filmCheck";
import { CatchUpSlip, catchUpKicker, catchUpSpoken } from "./join/CatchUpSlip";
import { FindingFilm, Settling } from "./join/Returning";
import { useArrival } from "./join/useArrival";
import { useReturn } from "./join/useReturn";
import { Invitation } from "./invite/Invitation";
import { InviteDock, useInvitationOut } from "./invite/InviteDock";
import type { BandView } from "./stage/Band";
import { bandWords, lineOfNames } from "./stage/bandModel";
import type { FilmActions } from "./stage/FilmMenu";
import { EmptyStage } from "./stage/EmptyStage";
import { Stage } from "./stage/Stage";
import { AboutTab } from "./sheet/AboutTab";
import { ConnectionTab } from "./sheet/ConnectionTab";
import { DebugTab } from "./sheet/DebugTab";
import { FilmsTab } from "./sheet/FilmsTab";
import { HelpTab } from "./sheet/HelpTab";
import { PeopleTab } from "./sheet/PeopleTab";
import type { SheetView } from "./sheet/RoomSheet";
import { useStage } from "./stage/useStage";
import { Button, Icon } from "./ui";
import { useCopies } from "./transfer/useCopies";
import { canShare, newRoomCode, normalizeRoomCode, successorOf } from "@theclearsky/easy-peer-room";
import { useWakeLock } from "./room/useWakeLock";
import { isTouchDevice } from "./player/fullscreen";
import type { TutorialContext } from "./tutorials/context";
import { useTutorial } from "./tutorials/useTutorial";
import { useRoom } from "./room/useRoom";
import { isNumber, readPreference, writePreference } from "./storage";

/** A phone's width. */
const NARROW_QUERY = "(max-width: 767px)";

/** A second click within this long is still the same double click: a sheet
 *  that closed on the first would let the second one land on the film. */
const DOUBLE_CLICK_MS = 260;

/** After a film on its own became a room, the invitation stays up this long
 *  even while the film plays on. */
const INVITE_MS = 12_000;

function App() {
  const { code: linkCode } = useParams();
  const { session: room, snapshot: roomSnapshot } = useRoom();
  // An invite link's code, shown on the start page as "You're invited". Read
  // at once, not when the room is ready: a guest would see the host's card
  // first, and lose what they had started to type when it changed.
  const [inviteCode, setInviteCode] = useState<string | null>(() =>
    linkCode ? normalizeRoomCode(linkCode) : null,
  );
  // ONE library + workspace for the app's lifetime (useState, never useMemo).
  const [app] = useState(createVideoWorkspace);
  const { library, openVideo, openedFiles, prompts } = app;
  // Every library question (unlink keep/remove, deletes, link mode) goes
  // through one accessible dialog — never window.confirm.
  const dialog = useChoiceDialog();
  useBackCloses(dialog.element !== null, cancelDialog);
  prompts.chooseUnlink = (plan) => dialog.ask(unlinkChoice(plan));
  prompts.confirm = async (request) =>
    (await dialog.ask(confirmChoice(request, { deleteBody }))) === "confirm";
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

  // After a reload: the room, the knock and the film of before, on their way back.
  const [booted, setBooted] = useState(false);
  const filmOn =
    active === null || active.kind === "welcome" || !activeTabId
      ? { shareId: null, title: null }
      : active.kind === "share"
        ? { shareId: active.key, title: shares?.view(active.key)?.title ?? "The film" }
        : { shareId: null, title: snapshot.activeFileName ?? workspace.label(activeTabId) };
  const back = useReturn({
    status: roomStatus,
    booted,
    film: filmOn,
    shares: shareSnapshot.shares,
    onOpen: (shareId) => void workspace.openTab(tabId("share", shareId)),
  });
  const returning = back.room?.inside === true;
  const { finding } = back;

  // An invite link (#/room/<code>) is put before whatever is open, unless it
  // is the room this tab is in, or was in before a reload. The invitation
  // holds until I am let in: taking the knock back leads to it.
  const comingBack = back.room !== null && back.room.code === (linkCode ? normalizeRoomCode(linkCode) : null);
  useEffect(() => {
    const code = linkCode ? normalizeRoomCode(linkCode) : null;
    if (!code || !roomSnapshot || comingBack) return;
    if (roomSnapshot.code === code && roomSnapshot.status.kind !== "idle") return;
    setInviteCode(code);
    void workspace.openTab("welcome:");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link, when the session is ready
  }, [linkCode, roomSnapshot === null, comingBack]);
  const roomIn = inRoom ? (roomSnapshot?.code ?? null) : null;
  useEffect(() => {
    if (roomIn) setInviteCode((invited) => (invited === roomIn ? null : invited));
  }, [roomIn]);

  // One click each: the start page hands over the (prefilled, editable)
  // name, face and room code.
  const createRoom = async (
    profile: { name: string; avatar: number },
    code: string,
  ) => {
    const session = await getRoomSession();
    rememberName(profile.name);
    rememberAvatar(profile.avatar);
    await session.rename(profile.name, profile.avatar);
    await session.create(code);
  };
  const joinRoom = async (
    profile: { name: string; avatar: number },
    code: string,
  ) => {
    if (!room) throw new Error("still getting ready, try again in a moment");
    rememberName(profile.name);
    rememberAvatar(profile.avatar);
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
      openedFiles.forgetLeftovers(keep);
      setBooted(true);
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
  const openFilm = async ({ tabId: id, behind = [] }: AppFilm) => {
    for (const other of behind) await workspace.openTab(other);
    const tab = parseTabId(id);
    if (workspace.getSnapshot().tabs.active !== id) {
      if (tab?.kind === "file") await workspace.openFile(tab.key);
      else await workspace.openTab(id);
    }
    stage.closeSheet();
  };
  /** A file just picked or dropped, as a film to show. */
  const openedFilm = (id: string): AppFilm => {
    const { name, size } = openedFiles.get(id)!;
    return {
      tabId: tabId("opened", id),
      name,
      resumeKey: `opened:${name}:${size}`,
      read: async () => {
        const file = openedFiles.get(id)?.file;
        if (!file) throw new Error("it needs to be picked again");
        return file;
      },
    };
  };
  /** Several at once: the first is tonight's film, the others open behind it. */
  const tonightsFilm = (ids: string[]): AppFilm | null =>
    ids.length === 0 ? null : { ...openedFilm(ids[0]), behind: ids.slice(1).map((id) => tabId("opened", id)) };
  const libraryFilm = (id: string): AppFilm => ({
    tabId: tabId("file", id),
    name: tree.nodes[id].name,
    resumeKey: pathOf(tree, id).join("/"),
    read: () => library.getFile(id),
  });
  const linkFolder = async () => {
    // Read-only or read & write? Asked before every link, so that nobody hands
    // over a folder for writing without meaning to. The picker then runs from
    // the dialog button's click, which still counts as the user's gesture.
    const access = await dialog.ask(accessChoice());
    if (access === "cancel") return;
    try {
      const handle = await pickFolder({ access, id: "watch-together-videos" });
      if (!handle) return;
      await workspace.link(handle, { access });
      stage.openSheet("films");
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

  const { activeSource, playerSources, openedEntry, elements, shareOf, startSharing, moveShare } = usePlayerSources({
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
  const doorStatus = roomStatus === "idle" && back.room ? (returning ? "in-room" : "waiting") : roomStatus;
  const mode = shellMode({ room: doorStatus, invited: inviteCode !== null, filmOpen });
  const hasBand = mode === "stage" || mode === "solo";
  const stage = useStage({
    filmKey: page === "video" || page === "share" ? activeTabId : null,
    band: hasBand,
    company: inRoom && Object.keys(roomSnapshot?.room?.members ?? {}).length > 1,
  });
  // Out of the room: its people's page goes with it.
  const { sheet, closeSheet } = stage;
  useEffect(() => {
    if (!inRoom && sheet === "people") closeSheet();
  }, [inRoom, sheet, closeSheet]);
  const tutorial = useTutorial(stage.setTour);
  const openConnection = () => stage.openSheet("connection");
  useUnsavedRelay(sheet === "connection", openConnection);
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
    onTap: stage.onFilmTap,
  });
  // ── film first: a picked film opens its room ──────────────────────────
  const door = useRef<DoorHandle>(null);
  const filmFirst = useFilmFirst({
    session: getRoomSession,
    createRoom: () => {
      const card = door.current?.values();
      const me = roomSnapshot?.me;
      const profile = card?.profile ?? { name: me?.name ?? "Guest", avatar: me?.avatar ?? 0 };
      return createRoom(profile, card?.code ?? newRoomCode());
    },
    openFilm,
    activeSource,
    elementOf: (id) => elements.current.get(id) ?? null,
    share: startSharing,
    onFilm: page === "video",
    inRoom,
    paper: stage.sizes,
  });
  const filmComing = filmFirst.state;
  const alone = inRoom && roomSnapshot?.online.size === 1;
  const invitation = useInvitationOut(inRoom ? (roomSnapshot?.code ?? null) : null, alone);
  const pickFilm = (origin: "start" | "room") =>
    void filmFirst.pick(origin, async () => tonightsFilm(await openedFiles.pick()));
  /** The film in hand, without a room. */
  const watchAlone = () => {
    if (filmComing.step === "idle") return;
    const { film } = filmComing;
    filmFirst.cancel();
    void openFilm(film as AppFilm);
  };
  const onFilmWay = (way: FilmWay) => {
    if (way === "cancel") filmFirst.cancel();
    else if (way === "retry") filmFirst.retry();
    else if (way === "another") pickFilm(inRoom ? "room" : "start");
    else watchAlone();
  };
  const makeItARoom = () => {
    if (!activeSource) return goToTicket();
    const source = activeSource;
    filmFirst.show({ tabId: source.tabId, name: source.title, read: async () => source.file }, "film");
  };
  // ── just let in ───────────────────────────────────────────────────────
  const { slip, opens } = useArrival({
    status: roomStatus,
    code: roomSnapshot?.code ?? null,
    owner: roomSnapshot?.room?.owner === roomSnapshot?.me.memberId,
    atRest: booted && page === "welcome" && filmComing.step === "idle",
    shares: shareSnapshot.shares,
    watching: page === "share",
    onOpen: (shareId) => void workspace.openTab(tabId("share", shareId)),
    onSlip: stage.wake,
  });
  useNotices({
    room,
    roomSnapshot,
    features,
    workspace,
    // (or about to be)
    watchingShare: active?.kind === "share" ? active.key : (back.opens ?? opens),
  });
  // The invitation comes up with the room, over a film that may be playing.
  const { wake } = stage;
  const becameRoom = filmComing.step === "shown" && filmComing.origin === "film";
  useEffect(() => {
    if (becameRoom) wake(INVITE_MS);
  }, [becameRoom, wake]);
  // The pages without a film print what went wrong themselves; over a film it
  // is a notice. (Not being allowed to show films has been said already.)
  const trouble = filmComing.step === "failed" && page !== "welcome" ? filmComing.why : null;
  const troubleWords = trouble && trouble.kind !== "not-allowed" ? filmWords(filmComing)!.text : null;
  const { cancel: dropFilmFirst, retry: retryFilmFirst } = filmFirst;
  useEffect(() => {
    if (!trouble) return;
    if (!troubleWords) {
      dropFilmFirst();
      return;
    }
    const id = toaster.show({ message: troubleWords, action: { label: "Try again", run: retryFilmFirst } });
    return () => toaster.dismiss(id);
  }, [trouble, troubleWords, dropFilmFirst, retryFilmFirst]);
  const { rooms: recentRooms, forget: forgetRoom } = useRecentRooms(roomSnapshot);
  // ── the remote and copies: asked of me, and asked by me ───────────────
  const remote = useRemote({
    room,
    roomSnapshot,
    shares,
    snapshot: shareSnapshot,
    watching: page === "share" && active ? active.key : null,
    activeTabId,
  });
  /** What a film picked from the title of one I show does to it. */
  const [replaceShown, setReplaceShown] = useState(true);
  const copies = useCopies({ room, features, library, workspace: app.workspace });
  const others = useMemo(() => [...remote.asks, ...copies.asks], [remote.asks, copies.asks]);
  const answerAsk = ({ kind, about, from }: Ask, yes: boolean) => {
    if (kind === "remote") return yes ? shares?.grantControl(about!, from) : shares?.denyControl(about!, from);
    return yes ? downloads?.accept(about!) : downloads?.decline(about!);
  };
  const lines = useLines([...remote.lines, ...copies.lines]);
  const requests = useRequests({
    session: room,
    snapshot: roomSnapshot,
    others,
    onAnswer: (ask, yes) => void answerAsk(ask, yes),
    onSettled: (message) => toaster.show({ message }),
  });

  // ── showing films of mine to the room ─────────────────────────────────
  /** Asked before something that others in the room would notice. */
  const asked = async (question: Question | null): Promise<boolean> =>
    question === null ||
    (await dialog.ask({
      title: question.title,
      body: question.lines.map((line) => (
        <Fragment key={line}>
          <span className="wt-consequence">{line}</span>{" "}
        </Fragment>
      )),
      choices: [{ id: "yes", label: question.yes, tone: "danger" }],
      cancelLabel: question.no,
    })) === "yes";
  const othersHere = Math.max(0, (roomSnapshot?.online.size ?? 1) - 1);
  const shownFilms = shareSnapshot.mine.map(({ title, streamViewers }) => ({ title, onStream: streamViewers }));
  const stopShowing = async (shareId: string) => {
    const share = shareSnapshot.mine.find((one) => one.shareId === shareId);
    if (share && (await asked(stopQuestion({ title: share.title, onStream: share.streamViewers }, { others: othersHere }))))
      shares?.stopShare(shareId);
  };
  const nextOwner = roomSnapshot?.room && roomSnapshot.room.owner === roomSnapshot.me.memberId ? successorOf(roomSnapshot.room) : null;
  const heir = nextOwner ? { name: room?.nameOf(nextOwner) ?? "Someone", here: roomSnapshot?.online.has(nextOwner) ?? false } : null;
  const confirmLeave = () => asked(leaveQuestion({ others: othersHere, code: roomSnapshot?.code ?? "the room", films: shownFilms, heir }));
  const mayShow = !roomSnapshot?.room || canShare(roomSnapshot.room, roomSnapshot.me.memberId);
  const whyNot = mayShow ? null : `${room?.nameOf(roomSnapshot!.room!.owner) ?? "The owner"} hasn’t let you show films here.`;
  // The owner took that back while a film of mine was on.
  const wasShown = useRef<readonly string[]>([]);
  useEffect(() => {
    const before = wasShown.current;
    wasShown.current = shareSnapshot.mine.map((share) => share.title);
    if (whyNot !== null && before.length > 0 && shareSnapshot.mine.length === 0)
      toaster.show({ message: `${whyNot} ${before.map((title) => filmLabel(title).title).join(" and ")} stopped for everyone.` });
  }, [shareSnapshot.mine, whyNot]);

  /** Another film of mine for the room: in the place of `instead`, or as well. */
  const showFilm = async (film: AppFilm, instead: { shareId: string; tabId: string; title: string } | null) => {
    const title = filmLabel(film.name).title;
    const result = await putOn(film, instead, {
      shareIn: (id) => shares?.isSharing(id) ?? null,
      check: async () => {
        const checked = await checkFilm(await film.read());
        if ("kind" in checked) return checked;
        checked.dispose();
        return null;
      },
      open: async () => {
        await openFilm(film);
        return workspace.getSnapshot().tabs.active === film.tabId;
      },
      retarget: moveShare,
      show: () => filmFirst.show(film, "room"),
    });
    if (result.kind === "replaced") toaster.show({ message: `The room sees ${title} now. It starts when you press play.` });
    else if (result.kind === "already") toaster.show({ message: `The room sees ${title} already.` });
    else if (result.kind === "failed") {
      const why = filmWords({ step: "failed", film, origin: "room", why: result.why });
      const still = shares?.isSharing(instead!.tabId) ? ` The room still sees ${filmLabel(instead!.title).title}.` : "";
      toaster.show({ message: `${result.why.kind === "not-shown" ? `${title} did not come on.` : why!.text}${still}` });
    }
  };
  /** The film on screen, for the room. With another of mine on: what becomes of that one? */
  const showThis = async (source: PlayerSource) => {
    const on = shareSnapshot.mine[0];
    if (!on || whyNot !== null) return void startSharing(source);
    const other = filmLabel(on.title).title;
    const choice = await dialog.ask({
      title: `Show ${filmLabel(source.title).title} to the room?`,
      body: `The room sees ${other} now.`,
      choices: [
        { id: "replace", label: "Replace for everyone", description: `Whoever is watching ${other} goes on with this film. ${other} keeps its place.`, tone: "primary" },
        { id: "both", label: "Show it as well", description: "Both films are on, and everyone picks which to watch." },
      ],
    });
    if (choice === "both") startSharing(source);
    else if (choice === "replace") moveShare(on.shareId, source.tabId);
  };

  const shareControls = (source: PlayerSource) => {
    if (!inRoom) return null;
    const share = shareOf(source.tabId);
    return (
      <ShowControls
        viewers={share ? share.streamViewers : null}
        why={whyNot}
        onShow={() => void showThis(source)}
        onStop={() => share && void stopShowing(share.shareId)}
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
      startLabel={alone && shareOf(source.tabId) ? "Start when your people are in" : undefined}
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

  const recentFilms = snapshot.recentFiles
    .filter((id) => tree.nodes[id])
    .map((id) => ({
      id,
      name: tree.nodes[id].name,
      detail: pathOf(tree, id).slice(0, -1).join("/"),
    }));
  const welcome = (
    <StartPage
      ref={door}
      session={room}
      snapshot={roomSnapshot}
      inviteCode={inRoom ? null : inviteCode}
      knockedAt={back.room && !returning ? back.room.code : null}
      onDismissInvite={() => setInviteCode(null)}
      onPickFilm={() => pickFilm("start")}
      film={filmFirst.covered && filmComing.step === "shown" ? { ...filmComing, step: "sharing", slow: false } : filmComing}
      onFilmWay={onFilmWay}
      onWatchAlone={() => {
        filmFirst.cancel();
        openVideoFile();
      }}
      onStartRoom={(profile, code) => createRoom(profile, code)}
      onJoin={(profile, code) => joinRoom(profile, code)}
      onOpenConnection={openConnection}
      onLinkFolder={() => void linkFolder()}
      canLinkFolders={canLinkFolders()}
      recentRooms={recentRooms}
      onForgetRoom={forgetRoom}
      recent={recentFilms}
      onOpenRecent={(id) => filmFirst.show(libraryFilm(id), "start")}
    />
  );

  // Tutorials offered for where you are (never started on their own).
  const tutorialContext: TutorialContext = {
    page,
    atDoor: mode === "join",
    inRoom,
    isOwner:
      !!roomSnapshot?.room &&
      roomSnapshot.room.owner === roomSnapshot.me.memberId,
    canShare:
      !!roomSnapshot?.room &&
      canShare(roomSnapshot.room, roomSnapshot.me.memberId),
    hasFolder: linked,
  };

  /** My copy of the film on screen, if it is someone else's. */
  const copyBusy = (shareId: string) =>
    transfers.some(
      (transfer) =>
        transfer.direction === "in" &&
        transfer.shareId === shareId &&
        (transfer.status === "asking" || transfer.status === "transferring" || transfer.status === "saving"),
    );
  const saveCopy =
    active?.kind === "share" && downloads && shares?.view(active.key)?.ended === false
      ? {
          disabled: !downloads.canSave() || copyBusy(active.key),
          run: () => void downloads.request(active.key),
        }
      : undefined;
  const copyWhy = downloads?.canSave()
    ? linked
      ? "Save a copy of this video into your linked folder"
      : "Save a copy of this video in this browser (then on to your device if you like)"
    : "Your library is not available right now";

  // ── the invitation: on the empty stage, over my film, behind INVITE ───
  const isOwner = tutorialContext.isOwner;
  const invite =
    inRoom && roomSnapshot?.code && roomSnapshot.link
      ? {
          invite: { code: roomSnapshot.code, link: roomSnapshot.link, from: roomSnapshot.me.name },
          seed: avatarSeed(roomSnapshot.me.avatar, roomSnapshot.me.memberId),
          owner: isOwner,
          onSent: invitation.sent,
          onNotice: (message: string) => void toaster.show({ message }),
        }
      : null;
  const filmLine = filmWords(filmComing);
  const myShare = shareSnapshot.mine[0] ?? null;
  const emptyStage = roomSnapshot?.room && (
    <EmptyStage
      owner={isOwner}
      ownerName={room?.nameOf(roomSnapshot.room.owner) ?? "The host"}
      sharers={shareSnapshot.shares.filter((share) => !share.ended).map((share) => share.sharerName)}
      mine={myShare?.title ?? null}
      shares={shareSnapshot.shares
        .filter((share) => !share.ended)
        .map((share) => ({
          shareId: share.shareId,
          title: share.title,
          sharerName: share.sharerName,
          sharerSeed: avatarSeed(room?.avatarOf(share.sharer), share.sharer),
        }))}
      onWatch={(shareId) => void workspace.openTab(tabId("share", shareId))}
      onBack={() => myShare && void workspace.activateTab(myShare.tabId)}
      onPick={isOwner ? () => pickFilm("room") : openVideoFile}
      busy={isUnderWay(filmComing)}
      film={filmLine && <FilmFirstLine words={filmLine} onWay={onFilmWay} />}
      invitation={invite && <Invitation {...invite} ground="dark" heading />}
      recent={
        <div className="st-recents">
          <RecentFilms
            films={recentFilms}
            title={isOwner ? "Recently watched · Click to show it to the room" : "Recently watched · Click to open it for yourself"}
            onOpen={(id) => (isOwner ? filmFirst.show(libraryFilm(id), "room") : void workspace.openFile(id))}
            onLinkFolder={canLinkFolders() ? () => void linkFolder() : undefined}
          />
        </div>
      }
    />
  );

  /** Whoever showed it is in the room no more. */
  const sharerLeft = (shareId: string) => {
    const view = shares?.view(shareId);
    return Boolean(view && roomSnapshot?.room && !(view.sharer in roomSnapshot.room.members));
  };

  let content;
  if (filmFirst.covered) content = welcome;
  else if (finding) content = <FindingFilm title={finding} />;
  else if (back.settling && !activeSource) content = <Settling code={back.room?.code ?? null} />;
  else if (page === "welcome") content = inRoom ? emptyStage : welcome;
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
        filesKey={`${openedFiles.getVersion()}:${Object.keys(tree.nodes).length}`}
        remote={remote.button}
        saveCopy={
          saveCopy && (
            <button type="button" className="wt-bar-btn wt-bar-copy" data-wt="save-copy" aria-label="Save a copy" title={copyWhy} disabled={saveCopy.disabled} onClick={saveCopy.run}>
              <Icon name="download" />
            </button>
          )
        }
        stage={onStage(activeTabId!)}
        shown={!stage.folded || stage.chatUnder}
        sharerLeft={sharerLeft(active.key)}
        onBack={{
          label: inRoom ? "Back to the room" : "Back to the start",
          run: () => void workspace.closeTabs([activeTabId!]).then(goToTicket),
        }}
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
  const roomName = returning ? back.room!.code : inRoom ? code : null;
  const holderId = mine ? mine.controller : theirs && !theirs.ended ? theirs.controller : null;
  const cameTo =
    slip !== null && code !== null
      ? {
          code,
          sharer: theirs && !theirs.ended ? theirs.sharerName : null,
          holder: holderId && holderId !== me?.memberId ? (room?.nameOf(holderId) ?? null) : null,
          here: people.length,
        }
      : null;
  const filmClock: BandView["clock"] = !activeTabId || page === "welcome" || page === "empty"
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
      };
  const band: BandView | null = hasBand
    ? {
        words: bandWords({
          room: roomName,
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
        knocks: requests.all.filter((ask) => ask.kind === "door").length,
        asks: requests.all.filter((ask) => ask.kind !== "door").length,
        copying: copies.print,
        unread: chatSnapshot.unread,
        viewers: mine ? mine.streamViewers : null,
        onShowToRoom: inRoom && activeSource && !mine && mayShow ? () => void showThis(activeSource) : undefined,
        clock: filmClock,
        arrival: cameTo && slip === "out" ? <CatchUpSlip facts={cameTo} clock={filmClock} /> : undefined,
        returning,
        aside: saveCopy && (
          <Button
            variant="act"
            icon="download"
            data-wt="save-copy"
            aria-label="Save a copy"
            className="wt-foot-act"
            title={copyWhy}
            disabled={saveCopy.disabled}
            onClick={saveCopy.run}
          >
            Save a copy
          </Button>
        ),
        alone: inRoom || returning
          ? undefined
          : filmComing.step === "opening" && filmComing.origin === "film"
            ? { label: "Opening the room…", busy: true, run: makeItARoom }
            : roomStatus !== "idle" && roomStatus !== "connecting"
              ? { label: "Back to the door", run: goToTicket }
              : { label: activeSource ? "Make it a room" : "Start a room", run: makeItARoom },
      }
    : null;
  if (band && finding) band.words = { title: filmLabel(finding).title, kicker: [roomName ?? "", "Finding the film again"] };
  if (band && cameTo && slip === "folded") band.words.kicker = catchUpKicker(cameTo);

  // ── the films that are open ───────────────────────────────────────────
  const tabLabel = (id: string) => {
    const parsed = parseTabId(id);
    if (parsed?.kind === "welcome") return "Start page";
    if (parsed?.kind !== "share") return workspace.label(id);
    const view = shares?.view(parsed.key);
    return view ? `${view.title} — ${view.sharerName}` : "Shared video";
  };
  /** Closing a tab I share stops the share: asked first, and then it all stays if I say no. */
  const closing = async (ids: readonly string[], close: () => Promise<unknown>) => {
    const shown = ids.flatMap((id) => shareOf(id) ?? []);
    for (const { title, streamViewers } of shown)
      if (!(await asked(stopQuestion({ title, onStream: streamViewers }, { others: othersHere }, true)))) return;
    for (const { shareId } of shown) shares?.stopShare(shareId);
    void close();
  };
  const closeTabs = (ids: readonly string[]) => closing(ids, () => workspace.closeTabs([...ids]));
  const tabOrder = snapshot.tabs.order;
  /** A film picked from the title of one the room sees is for the room, too. */
  const pickAnother = () => {
    if (!mine) return openVideoFile();
    const instead = replaceShown ? mine : null;
    void openedFiles.pick().then((ids) => {
      const film = tonightsFilm(ids);
      setReplaceShown(true);
      if (film) void showFilm(film, instead);
    });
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
    onClose: (id) => void closeTabs([id]),
    onPick: pickAnother,
    showing: mine ? { replace: replaceShown, onReplace: setReplaceShown, onStop: () => void stopShowing(mine.shareId) } : undefined,
    showToRoom: inRoom && activeSource && !mine && mayShow ? () => void showThis(activeSource) : undefined,
    next: activeSource?.onNext && activeSource.nextName ? { name: activeSource.nextName, run: activeSource.onNext } : undefined,
    saveCopy,
    onLibrary: () => stage.openSheet("films"),
    onStart: page === "welcome" ? undefined : goToTicket,
  };

  const openFilms = snapshot.tabs.order.length > 0 && (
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
      onClose={(ids) => void closeTabs(ids)}
      onReorder={(id, toIndex) => workspace.reorderTab(id, toIndex)}
      onPromote={(id) => workspace.promoteTab(id)}
      onCloseOthers={(id) => void closing(tabOrder.filter((other) => other !== id), () => workspace.closeOtherTabs(id))}
      onCloseRight={(id) => void closing(tabOrder.slice(tabOrder.indexOf(id) + 1), () => workspace.closeTabsToTheRight(id))}
      onCloseAll={() => void closing(tabOrder, () => workspace.closeAllTabs())}
      onReopen={() => void workspace.reopenClosedTab()}
      panelId="content"
    />
  );
  const libraryPane = (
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
  );

  // ── the room's card ───────────────────────────────────────────────────
  const myFilms = shareSnapshot.mine.map(({ shareId, tabId, title, streamViewers, controller }) => ({ shareId, tabId, title, onStream: streamViewers, controller }));
  const theirFilms = shareSnapshot.shares.filter((share) => !share.ended);
  const giveRemote = (shareId: string, to: string | null) => void shares?.grantControl(shareId, to);
  /** Who is in the room. With `doors`: a phone's page of its own around them. */
  const peoplePage = (doors?: ReactNode) =>
    inRoom && room && roomSnapshot?.room ? (
      <PeopleTab
        session={room}
        snapshot={roomSnapshot}
        holder={holderId ?? (mine ? roomSnapshot.me.memberId : theirs && !theirs.ended ? theirs.sharer : null)}
        mine={myFilms}
        others={theirFilms}
        asks={requests.all}
        onAnswer={(ask) => requests.answer(ask, true)}
        onGrant={giveRemote}
        onAsk={asked}
        onNotice={(message) => void toaster.show({ message })}
        leaving={{ others: othersHere, films: shownFilms, heir: heir?.name ?? null }}
        confirmLeave={confirmLeave}
        invite={invite?.invite ?? null}
        onSent={invitation.sent}
        phone={doors === undefined ? undefined : { doors, invitation: invite && <Invitation {...invite} ground="dark" heading />, note: remote.note }}
      />
    ) : null;
  const card: SheetView = {
    heading: inRoom && code ? `${code} · The room’s card` : "Watch Together",
    pages: {
      ...(inRoom && room && roomSnapshot?.room ? { people: peoplePage() } : {}),
      films: (
        <FilmsTab
          room={
            inRoom && room
              ? {
                  mine: myFilms,
                  others: theirFilms,
                  nameOf: (memberId) => room.nameOf(memberId),
                  onWatch: (shareId) => {
                    void workspace.openTab(tabId("share", shareId));
                    closeSheet();
                  },
                  onGoTo: (id) => {
                    void workspace.activateTab(id);
                    closeSheet();
                  },
                  onTakeBack: (shareId) => giveRemote(shareId, null),
                  onStop: (shareId) => void stopShowing(shareId),
                }
              : null
          }
          open={openFilms}
          recent={{
            films: recentFilms,
            onOpen: (id) => {
              void workspace.openFile(id);
              closeSheetSoon();
            },
          }}
          library={libraryPane}
        />
      ),
      connection: <ConnectionTab session={room} snapshot={roomSnapshot} />,
      help: (
        <HelpTab
          context={tutorialContext}
          running={tutorial.running}
          onStart={(id) => {
            closeSheet();
            tutorial.start(id);
          }}
          onStop={tutorial.stop}
        />
      ),
      about: <AboutTab />,
      debug: <DebugTab />,
    },
  };

  /** On the start card: a film dropped here opens a room, like a picked one. */
  const filmFirstHere = mode === "start";
  return (
    <FolderThemeProvider theme={stageTheme}>
      <Stage
        stage={stage}
        mode={mode}
        page={page}
        band={band}
        films={films}
        requests={requests}
        lines={lines}
        invite={(ground) => invite && <Invitation {...invite} ground={ground} heading={ground === "dark"} />}
        room={(doors) => peoplePage(doors)}
        remoteWith={holderId !== null && holderId !== me?.memberId ? (room?.nameOf(holderId) ?? null) : null}
        dock={
          invite && invitation.out && mine && page === "video" ? (
            <InviteDock
              note={
                filmComing.step === "shown" && !filmComing.streams
                  ? `This browser can’t stream the film to others. Friends will need their own copy of ${filmLabel(mine.title).title}.`
                  : undefined
              }
              onPutAway={invitation.putAway}
            >
              <Invitation {...invite} ground="dark" heading onPutAway={invitation.putAway} />
            </InviteDock>
          ) : null
        }
        onDockAway={invitation.putAway}
        covered={filmFirst.covered}
        dropWords={filmFirstHere ? "Drop a film to show it tonight" : "Drop a film to open it"}
        chat={inRoom ? chat : null}
        card={card}
        onDropFiles={(files) =>
          void droppedVideos(files).then(async (items) => {
            if (items.length === 0) {
              toaster.show({ message: "Only video files can be opened." });
              return;
            }
            const ids = await openedFiles.add(items);
            const film = filmFirstHere ? tonightsFilm(ids) : null;
            if (film) filmFirst.show(film, "start");
            else await openIds(ids);
          })
        }
        dialogs={
          <>
            {dialog.element}
            {tutorial.element}
          </>
        }
      >
        <div className="wt-stage-page" data-cover={filmFirst.covered || undefined} inert={filmFirst.covered}>
          {content}
        </div>
        <p className="wt-sr" role="status">
          {slip === "out" && cameTo && catchUpSpoken(cameTo)}
        </p>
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
