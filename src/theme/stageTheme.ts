import type { EfmTheme } from '@theclearsky/easy-folder-management-ui/ui';

/**
 * The folder library dressed for the app: paper, like the room's card it is
 * in, and everything that opens over the page (menus, dialogs) is a paper
 * slip. Colours come from the `--efm-*` tokens in index.css (`.efm-paper`
 * swaps them for a subtree); these slots carry what tokens cannot.
 *
 * Classes here are the APP's own Tailwind (unprefixed); the library's `cn`
 * makes them win over its `efm:` defaults property by property.
 */
const PAPER = 'efm-paper rounded-[2px] border-ink';
const LABEL = 'font-label font-bold uppercase';
const KICKER = 'font-label text-[length:var(--wt-t1)] leading-none font-extrabold tracking-[0.22em] uppercase';
const ACT = 'rounded-none px-0 font-label text-[13px] font-bold underline decoration-1 underline-offset-4 hover:bg-transparent hover:decoration-2 disabled:font-medium disabled:text-soft disabled:no-underline disabled:opacity-100';
const BUTTON = 'rounded-[2px] font-bold';
const INK_BUTTON = `${BUTTON} bg-ink text-paper`;
const LINE_BUTTON = `${BUTTON} border border-ink bg-transparent text-ink`;
const WAX_BUTTON = `${BUTTON} bg-wax text-white`;
const TITLE = 'font-display text-[22px] leading-[1.2] font-extrabold text-ink';

const stageTheme: EfmTheme = {
  // (The list of films is as long as it is: the sheet around it scrolls, see library.css.)
  fileSidebar: {
    root: 'h-auto w-full max-w-none border-0 bg-transparent text-[15px]',
    header: 'border-0 px-0 py-0',
    title: `${KICKER} text-kick-paper`,
    toolbarButton: ACT,
    modeRow: 'border-0 px-0 py-0 gap-4 text-[13px] text-soft',
    modeLabel: 'wt-lib-place font-semibold text-ink',
    accessTag: `${LABEL} rounded-[2px] border-ink text-[11px] tracking-[0.14em] text-ink`,
    selectionBar: 'wt-lib-bar border-0 px-0 py-0 gap-4',
    tree: 'wt-lib-tree overflow-visible flex-none min-h-[44px] p-0',
    row: 'wt-lib-row h-[32px] gap-2 text-[15px] pointer-coarse:h-[44px]',
    rowIcon: 'text-soft',
    rowChevron: 'text-ink text-[12px]',
    rowActive: 'wt-lib-on font-bold text-ink',
    rowSelected: 'bg-ink/10',
    rowFocused: 'shadow-none',
    rowInert: 'opacity-100 text-soft',
    rowRenameInput: 'h-[28px] rounded-none border-0 border-b-2 border-ink bg-paper-lit text-[15px]',
    empty: 'px-0 py-2 text-[13px] text-soft',
    notice: 'wt-lib-word border-0 bg-paper-lit text-[13px] text-ink',
    error: 'wt-lib-word border-0 bg-paper-lit text-[13px] text-red-ink',
  },
  tabStrip: {
    root: 'h-[38px] border-ink/25 bg-transparent pointer-coarse:h-[46px]',
    tab: 'max-w-[240px] border-ink/20 text-[13px] font-semibold',
    tabActive: 'bg-paper-lit text-ink shadow-[inset_0_-3px_0_var(--wt-crimson)]',
    tabInactive: 'text-soft hover:bg-paper2 hover:text-ink',
    tabLabelMissing: 'opacity-100',
    overflowButton: 'border-ink/25 text-ink hover:bg-paper2',
  },
  menu: {
    content: `${PAPER} shadow-[0_12px_24px_-8px_rgb(0_0_0/0.7)]`,
    item: 'rounded-none text-[13px] font-semibold',
  },
  choiceDialog: {
    panel: `${PAPER} shadow-edge-card`,
    title: TITLE,
    body: 'text-[15px] text-soft',
    choice: BUTTON,
    choicePrimary: INK_BUTTON,
    choiceNeutral: LINE_BUTTON,
    choiceDanger: WAX_BUTTON,
    card: 'rounded-[2px] border-ink hover:bg-paper2',
    cardLabel: 'text-[18px] font-bold text-ink',
    cardDescription: 'text-soft',
    cancel: LINE_BUTTON,
    progressTrack: 'h-[3px] rounded-none bg-ink/20',
    progressBar: 'rounded-none bg-ink',
  },
  unsavedDialog: {
    panel: `${PAPER} shadow-edge-card`,
    title: TITLE,
    discard: WAX_BUTTON,
    cancel: LINE_BUTTON,
    save: INK_BUTTON,
  },
  emptyState: {
    title: 'font-display text-[30px] leading-[1.2] font-extrabold text-on-dark',
    rowButton: 'rounded-[2px]',
    hint: 'text-muted',
  },
};

export { stageTheme };
