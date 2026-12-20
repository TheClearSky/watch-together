import { ABOUT_LINKS, EVENING } from '../start/about';
import { Icon, Kicker } from '../ui';

/** What this is and what it is made of. */
function AboutTab() {
  return (
    <div className='wt-card-page' data-wt='about-page'>
      <section className='wt-card-sec'>
        <Kicker as='h3'>How the evening goes</Kicker>
        <ol className='wt-evening'>
          {EVENING.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </section>
      <section className='wt-card-sec wt-card-rule'>
        <Kicker as='h3'>Watch Together</Kicker>
        <p className='wt-card-p'>Watch films together, each on your own screen. The film plays from the computer it is on; nothing is uploaded, and there is no account.</p>
      </section>
      <section className='wt-card-sec wt-card-hair'>
        <Kicker as='h3'>What it is made of</Kicker>
        <ul className='wt-about'>
          {ABOUT_LINKS.map(({ label, href }) => (
            <li key={label}>
              <a className='wt-act' href={href} target='_blank' rel='noreferrer'>
                {label} <Icon name='ext' size={14} />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export { AboutTab };
