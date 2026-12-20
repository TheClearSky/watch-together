import type { EfmTheme } from '@theclearsky/easy-folder-management-ui/ui';

/**
 * The folder library dressed for the app: the sidebar and the tab strip are
 * night, and everything that opens over the page (menus, dialogs, toasts) is a
 * paper slip. Colours come from the `--efm-*` tokens in index.css (`.efm-paper`
 * swaps them for a subtree); these slots carry what tokens cannot.
 *
 * Classes here are the APP's own Tailwind (unprefixed); the library's `cn`
 * makes them win over its `efm:` defaults property by property.
 */
const PAPER = 'efm-paper rounded-[2px] border-ink';
const LABEL = 'font-label font-bold uppercase';
const BUTTON = 'rounded-[2px] font-bold';
const INK_BUTTON = `${BUTTON} bg-ink text-paper`;
const LINE_BUTTON = `${BUTTON} border border-ink bg-transparent text-ink`;
const WAX_BUTTON = `${BUTTON} bg-wax text-white`;
const TITLE = 'font-display text-[22px] leading-[1.2] font-extrabold text-ink';

const stageTheme: EfmTheme = {
  fileSidebar: {
    header: 'border-b border-edge-dark/60',
    title: `${LABEL} text-[13px] tracking-[0.18em] text-muted`,
    toolbarButton: 'rounded-[2px]',
    accessTag: `${LABEL} rounded-[2px] text-[11px] tracking-[0.14em]`,
    accessTagReadWrite: 'border-edge-dark text-on-dark',
    rowActive: 'bg-muted/20 text-on-dark font-semibold',
    rowSelected: 'bg-muted/12',
    empty: 'text-muted',
  },
  tabStrip: {
    root: 'border-b border-edge-dark/60 bg-night',
    tabActive: 'bg-night2 text-on-dark shadow-[inset_0_-3px_0_var(--wt-crimson)]',
    tabInactive: 'text-muted hover:text-on-dark',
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
  // Toasts at the TOP: the band is at the foot. Low enough to clear the bar
  // over someone else's film, with its line about your own copy.
  toaster: {
    viewport: 'top-[88px] bottom-auto max-sm:top-[128px] max-sm:inset-x-3 max-sm:items-stretch',
    toast: `${PAPER} shadow-edge-slip`,
    action: `${INK_BUTTON} px-3 hover:bg-soft pointer-coarse:min-h-11`,
  },
  emptyState: {
    title: 'font-display text-[30px] leading-[1.2] font-extrabold text-on-dark',
    rowButton: 'rounded-[2px]',
    hint: 'text-muted',
  },
};

export { stageTheme };
