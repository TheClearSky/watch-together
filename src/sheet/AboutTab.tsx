import { Icon } from '../ui';

const LINKS = [
  { label: 'Source', href: 'https://github.com/TheClearSky/watch-together' },
  { label: 'Licences', href: `${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt` },
  { label: 'Subtitle renderer notices', href: `${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt` },
];

/** What this is and what it is made of. */
function AboutTab() {
  return (
    <div className='wt-card-page wt-card-sec'>
      <p className='wt-card-p'>Watch films together, each on your own screen. The film plays from the computer it is on; nothing is uploaded, and there is no account.</p>
      <ul className='wt-about'>
        {LINKS.map(({ label, href }) => (
          <li key={label}>
            <a className='wt-act' href={href} target='_blank' rel='noreferrer'>
              {label} <Icon name='ext' size={14} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { AboutTab };
