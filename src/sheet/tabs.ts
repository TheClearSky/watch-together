/** The pages of the room's card, in the order they are printed. */
const SHEET_TABS = [
  { id: 'people', label: 'People' },
  { id: 'films', label: 'Films' },
  { id: 'connection', label: 'Connection' },
  { id: 'help', label: 'Help' },
  { id: 'about', label: 'About' },
  { id: 'debug', label: 'Debug' },
] as const;

type SheetTab = (typeof SHEET_TABS)[number]['id'];

/** What MORE stands for: the pages without a name of their own on the band. */
const underMore = (tab: SheetTab | null) => tab === 'connection' || tab === 'about' || tab === 'debug';

/** Where MORE leads: the first page there is. */
const moreTab = (inRoom: boolean): SheetTab => (inRoom ? 'people' : 'connection');

export { moreTab, SHEET_TABS, underMore };
export type { SheetTab };
