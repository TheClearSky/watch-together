import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTutorial } from '@theclearsky/easy-tutorial-builder/schema';
import type { Condition, Step, Tutorial } from '@theclearsky/easy-tutorial-builder';
import { overlapArea, placeGuide } from '../guide/placement';
import { isSettled, spring, stepSpring } from '../guide/spring';
import { TUTORIAL_IDS, TUTORIAL_META } from '../tutorials/catalog';
import { tutorialsForContext } from '../tutorials/context';
import type { TutorialContext } from '../tutorials/context';
import { SELECTORS } from '../tutorials/dom';
import { isPlainTarget, plainTargets, tutorialKit } from '../tutorials/kit';
import { plainText } from '../tutorials/markup';
import { NAMES, withNames } from '../tutorials/names';
import { isPrinted, printedLabels } from './printedLabels';
import { SCRIPTS } from '../tutorials/scripts';

const base: TutorialContext = { page: 'welcome', atDoor: false, inRoom: false, isOwner: false, canShare: false, hasFolder: false };
const ctx = (patch: Partial<TutorialContext>): TutorialContext => ({ ...base, ...patch });
const owner = { inRoom: true, isOwner: true, canShare: true };
const guest = { inRoom: true, canShare: true };

describe('tutorialsForContext', () => {
  it.each<[string, Partial<TutorialContext>, string[]]>([
    ['start', {}, ['welcome-tour', 'create-room', 'join-room', 'open-video']],
    ['start, a folder is linked', { hasFolder: true }, ['create-room', 'join-room', 'open-video', 'welcome-tour']],
    ['at a door', { atDoor: true }, ['join-room', 'watch-share', 'welcome-tour']],
    ['stage with no film, owner', owner, ['create-room', 'share-tab', 'owner-controls']],
    ['stage with no film, guest', guest, ['watch-share', 'share-tab', 'welcome-tour']],
    ['stage with no film, guest who may not show', { inRoom: true }, ['watch-share', 'welcome-tour']],
    ['solo', { page: 'video' }, ['player-basics', 'create-room', 'open-video']],
    ['my film on the stage, owner', { page: 'video', ...owner }, ['share-tab', 'owner-controls', 'player-basics']],
    ['my film on the stage, guest', { page: 'video', ...guest }, ['share-tab', 'player-basics']],
    ['my film, and I may not show it', { page: 'video', inRoom: true }, ['player-basics', 'watch-share']],
    ['share', { page: 'share', ...guest }, ['watch-share', 'player-basics']],
    ['share, owner', { page: 'share', ...owner }, ['watch-share', 'player-basics', 'owner-controls']],
    ['empty, solo', { page: 'empty' }, ['open-video', 'welcome-tour', 'create-room', 'join-room']],
    ['empty, in a room', { page: 'empty', inRoom: true }, ['open-video', 'watch-share']],
  ])('%s', (_name, patch, expected) => {
    expect(tutorialsForContext(ctx(patch)).forThisPage).toEqual(expected);
  });

  it('always lists every tutorial once under all, and never duplicates', () => {
    const pages = ['welcome', 'video', 'share', 'empty'] as const;
    const either = [false, true];
    for (const page of pages)
      for (const atDoor of either)
        for (const inRoom of either)
          for (const isOwner of either)
            for (const canShare of either)
              for (const hasFolder of either) {
                const choice = tutorialsForContext({ page, atDoor, inRoom, isOwner, canShare, hasFolder });
                expect(choice.all).toEqual([...TUTORIAL_IDS]);
                expect(new Set(choice.forThisPage).size).toBe(choice.forThisPage.length);
                expect(choice.forThisPage.length).toBeGreaterThan(0);
                for (const id of choice.forThisPage) expect(TUTORIAL_IDS).toContain(id);
              }
  });

  it('is pure: same input, same output, input untouched', () => {
    const input = Object.freeze(ctx({ page: 'video', inRoom: true, canShare: true }));
    expect(tutorialsForContext(input)).toEqual(tutorialsForContext(input));
  });
});

// ── scripts ─────────────────────────────────────────────────────────────

function conditionsOf(step: Step): Condition[] {
  const found: Condition[] = [];
  const walk = (condition: Condition) => {
    found.push(condition);
    if ('not' in condition) walk(condition.not);
    if ('all' in condition) condition.all.forEach(walk);
    if ('any' in condition) condition.any.forEach(walk);
  };
  if (step.skipIf) walk(step.skipIf);
  if (step.type === 'branch') walk(step.if);
  if (step.type === 'point') for (const transition of step.advance) if ('when' in transition) walk(transition.when);
  return found;
}

const PAGES = ['welcome', 'video', 'share', 'empty'];

describe('bundled scripts', () => {
  it('has one script per catalogue entry', () => {
    expect(Object.keys(SCRIPTS).sort()).toEqual([...TUTORIAL_IDS].sort());
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s validates against the kit schema', (id) => {
    const parsed = parseTutorial(tutorialKit, SCRIPTS[id]);
    if (!parsed.ok) throw new Error(parsed.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
    // …and survives the JSON round trip a script from a docs link would take.
    const fromJson = parseTutorial(tutorialKit, JSON.stringify(SCRIPTS[id]), { maxBytes: 512_000 });
    expect(fromJson.ok).toBe(true);
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s matches its catalogue entry', (id) => {
    const script = SCRIPTS[id];
    const meta = TUTORIAL_META[id];
    expect(script.id).toBe(id);
    expect(script.title).toBe(meta.title);
    expect(script.estimatedMinutes).toBe(meta.minutes);
    expect(script.revision).toBe(meta.revision);
    for (const capability of script.requires ?? []) expect(tutorialKit.capabilities).toContain(capability);
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s names only real things in its arguments', (id) => {
    const script: Tutorial = SCRIPTS[id];
    for (const step of script.steps) {
      for (const condition of conditionsOf(step)) {
        if (!('pred' in condition)) continue;
        if (condition.pred === 'shown') expect(isPlainTarget(condition.args?.target), `${step.id}: shown`).toBe(true);
        if (condition.pred === 'page.is') expect(PAGES).toContain(condition.args?.page);
      }
      if (step.type !== 'point') continue;
      for (const ref of [step.target, ...(step.allow ?? [])]) {
        expect(ref.args, `${step.id}: ${ref.name} takes no args`).toBeUndefined();
      }
      for (const transition of step.advance) {
        if ('on' in transition && transition.on.event === 'clicked') {
          expect(isPlainTarget(transition.on.args?.target), `${step.id}: clicked target`).toBe(true);
        }
      }
    }
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s can always be gone through: ends, goals and questions', (id) => {
    const script: Tutorial = SCRIPTS[id];
    const ids = script.steps.map((step) => step.id);
    expect(script.steps.at(-1)?.type).toBe('end');
    for (const step of script.steps) {
      // A pointing step must have a way forward that the visitor can cause.
      if (step.type === 'point') expect(step.advance.length, step.id).toBeGreaterThan(0);
      // "Skip this step" and Next go to the step below: never round in a circle.
      if (step.type === 'branch') {
        const at = ids.indexOf(step.id);
        expect(ids.indexOf(step.then), step.id).toBeGreaterThan(at);
        expect(ids.indexOf(step.else), step.id).toBeGreaterThan(at);
      }
    }
  });
});

// ── what Pop says ───────────────────────────────────────────────────────

/** Every text of a script: its lines, hints and buttons of its own. */
function textsOf(script: Tutorial): string[] {
  return script.steps.flatMap((step) => [
    ...('lines' in step ? (step.lines ?? []) : []).map((line) => line.say),
    ...(step.type === 'point' ? (step.hint ?? []) : []).map((line) => line.say),
  ]);
}

const bold = (text: string) => [...text.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1]);
const italic = (text: string) => [...text.replace(/\*\*[^*]+\*\*/g, '').matchAll(/\*([^*]+)\*/g)].map((match) => match[1]);
const tokens = (text: string) => [...text.matchAll(/\{([^}]*)\}/g)].map((match) => match[1]);

describe('the names Pop uses', () => {
  const labels = printedLabels();

  it('the labels of the app are found in its source, as they are printed', () => {
    for (const name of ['Pick a film…', 'Watch just for me', 'Join', 'INVITE', 'Let in', 'Ask … for the remote', 'Their stream', 'Everyone', 'Make it a room', 'Link folder…', '?']) expect(labels, name).toContain(name);
    expect(isPrinted('MAKE IT A ROOM', labels)).toBe(true);
    // (names that were there once)
    for (const gone of ['🎞 Open', '◎ Room', 'Share', 'Welcome', 'Make It A Room']) expect(isPrinted(gone, labels), gone).toBe(false);
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s: every button it names is in the app, word for word', (id) => {
    for (const text of textsOf(SCRIPTS[id])) for (const name of bold(text)) expect(isPrinted(name, labels), `“${name}” in: ${text}`).toBe(true);
  });

  it('so is every name that depends on the screen', () => {
    for (const [key, name] of Object.entries(NAMES)) for (const words of name.words) for (const button of bold(words)) expect(isPrinted(button, labels), `${key}: “${button}”`).toBe(true);
    const used = new Set(TUTORIAL_IDS.flatMap((id) => textsOf(SCRIPTS[id]).flatMap(tokens)));
    expect([...used].sort()).toEqual(Object.keys(NAMES).sort());
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s: every tutorial it sends on to has that title', (id) => {
    const titles = TUTORIAL_IDS.map((other) => TUTORIAL_META[other].title);
    for (const text of textsOf(SCRIPTS[id])) for (const title of italic(text)) if (/^\p{Lu}/u.test(title)) expect(titles, text).toContain(title);
  });

  it.each(TUTORIAL_IDS.map((id) => [id]))('%s: short and plain', (id) => {
    for (const text of textsOf(SCRIPTS[id])) {
      expect(text.length, text).toBeLessThanOrEqual(190);
      expect(text, 'no pictures in the text').not.toMatch(/\p{Extended_Pictographic}/u);
    }
    for (const step of SCRIPTS[id].steps) if ('lines' in step) expect(step.lines?.length ?? 0, step.id).toBeLessThanOrEqual(3);
  });

  it('a name that nobody knows stays as it is', () => {
    expect(withNames('{nobody} {people}')).toBe('{nobody} **PEOPLE**');
  });
});

describe('the ticks', () => {
  const stored = (finished: object) => {
    const data = new Map([['watch-together.tutorials', JSON.stringify({ finished, checkpoint: null })]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) });
    vi.resetModules();
    return import('../tutorials/progress');
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('one from an older text counts', async () => {
    const { isTutorialDone } = await stored({ 'create-room': { revision: 2, outcome: 'completed', at: 1 }, 'join-room': { revision: 2, outcome: 'skipped', at: 1 } });
    expect(isTutorialDone('create-room')).toBe(true);
    expect(isTutorialDone('join-room')).toBe(false);
    expect(isTutorialDone('share-tab')).toBe(false);
  });

  it('looking in again and leaving halfway does not take it away', async () => {
    const { isTutorialDone, tutorialProgress } = await stored({ 'create-room': { revision: 2, outcome: 'completed', at: 1 } });
    tutorialProgress.markFinished('create-room', 5, 'skipped');
    expect(isTutorialDone('create-room')).toBe(true);
    tutorialProgress.markFinished('share-tab', 2, 'aborted');
    expect(isTutorialDone('share-tab')).toBe(false);
    tutorialProgress.markFinished('share-tab', 2, 'completed');
    expect(isTutorialDone('share-tab')).toBe(true);
  });
});

// ── kit targets ─────────────────────────────────────────────────────────

/** A strict check of the selector subset the kit uses: type, #id, .class,
 *  [attr], [attr="v"], [attr^="v"], descendant / child combinators, lists. */
function isWellFormedSelector(selector: string): boolean {
  const compound = /^(?:[a-z][a-z0-9-]*|\*)?(?:#[A-Za-z][\w-]*|\.[A-Za-z][\w-]*|\[[a-z][a-z0-9-]*(?:[~|^$*]?="[^"\\]*")?\]|:[a-z-]+)*$/;
  // Split into selector lists and tokens OUTSIDE quotes and brackets.
  const lists: string[][] = [[]];
  let token = '';
  let quoted = false;
  let depth = 0;
  const flush = () => {
    if (token !== '') lists[lists.length - 1].push(token);
    token = '';
  };
  for (const char of selector) {
    if (quoted) {
      token += char;
      if (char === '"') quoted = false;
    } else if (char === '"') {
      quoted = true;
      token += char;
    } else if (char === '[') {
      depth += 1;
      token += char;
    } else if (char === ']') {
      depth -= 1;
      if (depth < 0) return false;
      token += char;
    } else if (depth > 0) token += char;
    else if (/\s/.test(char)) flush();
    else if (char === '>') {
      flush();
      lists[lists.length - 1].push('>');
    } else if (char === ',') {
      flush();
      lists.push([]);
    } else token += char;
  }
  flush();
  if (quoted || depth !== 0) return false;
  return lists.every(
    (tokens) =>
      tokens.length > 0 &&
      tokens[0] !== '>' &&
      tokens[tokens.length - 1] !== '>' &&
      tokens.every((part, index) => (part === '>' ? tokens[index - 1] !== '>' : compound.test(part))),
  );
}

describe('kit targets', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('the selector checker itself rejects broken selectors', () => {
    expect(isWellFormedSelector('header button[aria-label="Library"]')).toBe(true);
    expect(isWellFormedSelector('[role="tab"][id^="content-tab-share:"]')).toBe(true);
    expect(isWellFormedSelector('header button[aria-label="Library"')).toBe(false);
    expect(isWellFormedSelector('button[aria-label=Library]')).toBe(false);
    expect(isWellFormedSelector('a,,b')).toBe(false);
    expect(isWellFormedSelector('> a')).toBe(false);
  });

  it.each(Object.entries(SELECTORS))('%s is a well-formed selector', (_name, selector) => {
    expect(isWellFormedSelector(selector), selector).toBe(true);
  });

  it('every target, predicate, name and assist is safe when nothing is on screen (and uses only known selectors)', async () => {
    const asked = new Set<string>();
    vi.stubGlobal('document', {
      querySelectorAll: (selector: string) => {
        asked.add(selector);
        return [];
      },
      querySelector: (selector: string) => {
        asked.add(selector);
        return null;
      },
      fullscreenElement: null,
    });
    for (const name of tutorialKit.targetNames) {
      const resolve = tutorialKit.targets[name] as (args: object) => unknown;
      expect(resolve({ title: 'Invite' }), name).toBeNull();
    }
    for (const name of tutorialKit.predicateNames) {
      const predicate = tutorialKit.predicates![name] as (args: object) => boolean;
      expect(typeof predicate({ page: 'welcome', target: 'go.people', n: 1 }), name).toBe('boolean');
      expect(typeof predicate({}), name).toBe('boolean');
    }
    // Nothing on screen: not in a room, no video, no ticket, no share.
    for (const name of ['room.in', 'video.open', 'video.playing', 'page.start', 'start.codeValid', 'share.open', 'room.isOwner'] as const) {
      expect(tutorialKit.predicates![name]({}), name).toBe(false);
    }
    for (const name of tutorialKit.assistNames) {
      const assist = tutorialKit.assists![name] as (args: object) => unknown;
      await expect(Promise.resolve(assist({})), name).resolves.toBeUndefined();
    }
    for (const key of Object.keys(NAMES)) expect(withNames(`{${key}}`), key).toBe(NAMES[key].words[0]);
    const known = new Set<string>(Object.values(SELECTORS));
    for (const selector of asked) expect(known.has(selector), selector).toBe(true);
    expect(asked.size).toBeGreaterThan(10);
  });

  it('every plain target can report clicks', () => {
    for (const name of Object.keys(plainTargets)) expect(tutorialKit.targetNames).toContain(name);
    expect(tutorialKit.events).toContain('clicked');
  });
});

// ── Pop's placement ─────────────────────────────────────────────────────

describe('placeGuide', () => {
  const desktop = { width: 1280, height: 760 };
  const phone = { width: 412, height: 839 }; // Pixel 7, CSS px
  const guideDesktop = { width: 430, height: 170 };
  const guidePhone = { width: 396, height: 200 };

  const targets = (viewport: { width: number; height: number }) => [
    { x: 8, y: 6, width: 90, height: 30 }, // header, left
    { x: viewport.width - 120, y: 6, width: 110, height: 30 }, // header, right (Room)
    { x: viewport.width / 2 - 20, y: viewport.height - 50, width: 40, height: 36 }, // player control
    { x: viewport.width - 340, y: 120, width: 330, height: 120 }, // room-panel section
    { x: 0, y: 40, width: 280, height: 500 }, // sidebar
    { x: viewport.width / 2 - 100, y: viewport.height / 2 - 30, width: 200, height: 60 }, // dialog field
  ];

  it.each([
    ['desktop', desktop, guideDesktop],
    ['phone', phone, guidePhone],
  ] as const)('%s: inside the viewport and never over the target', (_name, viewport, box) => {
    for (const target of targets(viewport)) {
      const placed = placeGuide(viewport, box, target);
      expect(placed.x).toBeGreaterThanOrEqual(0);
      expect(placed.y).toBeGreaterThanOrEqual(0);
      expect(placed.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(placed.y + box.height).toBeLessThanOrEqual(viewport.height);
      const rect = { x: placed.x, y: placed.y, width: box.width, height: box.height };
      expect(overlapArea(rect, target), JSON.stringify({ target, placed })).toBe(0);
    }
  });

  it('honours a preferred side when it fits', () => {
    const target = { x: 500, y: 300, width: 100, height: 40 };
    expect(placeGuide(desktop, guideDesktop, target, 'top').side).toBe('top');
    expect(placeGuide(desktop, guideDesktop, target, 'bottom').side).toBe('bottom');
  });

  it('talking (no target): bottom-right on a computer, bottom-centre on a phone', () => {
    expect(placeGuide(desktop, guideDesktop, null)).toEqual({ x: 1280 - 430 - 12, y: 760 - 170 - 12, side: 'corner' });
    const onPhone = placeGuide(phone, { width: 300, height: 180 }, null);
    expect(onPhone.x).toBe((412 - 300) / 2);
  });

  it('keeps off what the visitor has to press, and off the other buttons while there is room', () => {
    // A bar of buttons at the foot, the target in the middle of it, and one more to press just above.
    const bar = Array.from({ length: 12 }, (_, index) => ({ x: 40 + index * 100, y: 700, width: 80, height: 36 }));
    const above = { x: 560, y: 520, width: 200, height: 60 };
    const placed = placeGuide(desktop, guideDesktop, bar[6], 'auto', { needed: [above], controls: bar });
    const rect = { x: placed.x, y: placed.y, ...guideDesktop };
    for (const other of [above, ...bar]) expect(overlapArea(rect, other), JSON.stringify({ placed, other })).toBe(0);
    expect(rect.y + rect.height).toBeLessThan(700);
  });

  it('no free place: the target goes first, then what is needed', () => {
    const needed = { x: 8, y: 300, width: 396, height: 60 };
    const controls = [{ x: 8, y: 500, width: 396, height: 300 }];
    const placed = placeGuide(phone, { width: 396, height: 280 }, { x: 8, y: 420, width: 396, height: 50 }, 'auto', { needed: [needed], controls });
    const rect = { x: placed.x, y: placed.y, width: 396, height: 280 };
    expect(overlapArea(rect, needed)).toBe(0);
    expect(overlapArea(rect, { x: 8, y: 420, width: 396, height: 50 })).toBe(0);
  });

  it('a target covering the screen: the corner that hides the least of it', () => {
    const placed = placeGuide(phone, guidePhone, { x: 0, y: 0, width: 412, height: 839 });
    expect(placed.side).toBe('corner');
  });
});

describe('spring and text', () => {
  it('the spring settles on its target, even with a huge frame gap', () => {
    const s = spring(0);
    s.target = 100;
    stepSpring(s, 5);
    expect(isSettled(s, 0.5)).toBe(true);
    expect(s.value).toBeCloseTo(100, 0);
  });

  it('plain text drops the markup', () => {
    expect(plainText([{ say: 'Press **Play** or [[Space]] — *really* `now`' }])).toBe('Press Play or Space — really now');
  });
});
