import { Icon } from '../ui';

/** The page that measures this network. Nothing is measured before it is opened. */
function NetworkCheck() {
  return (
    <p className='wt-card-p wt-netcheck'>
      <a className='wt-act' href={`${import.meta.env.BASE_URL}?netprobe`} target='_blank' rel='noreferrer' data-wt='network-check'>
        Network check
      </a>{' '}
      opens in a new tab <Icon name='ext' size={14} />
    </p>
  );
}

export { NetworkCheck };
