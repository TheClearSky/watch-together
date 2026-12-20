/** What the app is, in six lines, and what it is made of. */
const EVENING = [
  "Pick a film. Its title is printed on tonight's card.",
  'Copy the invitation. Friends knock, you let them in.',
  'The film plays from your computer. Nothing is uploaded.',
  'Everyone sees the same moment, kept in sync.',
  'Hand someone the remote, and take it back any time.',
  'Own the same file? Play your own copy in full quality.',
];

const ABOUT_LINKS = [
  { label: 'Source', href: 'https://github.com/TheClearSky/watch-together', away: true },
  { label: 'Licences', href: `${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`, away: false },
  { label: 'Subtitle renderer notices', href: `${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`, away: false },
];

export { ABOUT_LINKS, EVENING };
