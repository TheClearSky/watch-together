import { DebugLogActions } from '../debuglog/DebugLogButton';
import { Kicker } from '../ui';
import { NetworkCheck } from './NetworkCheck';

/** For when a room will not connect. */
function DebugTab() {
  return (
    <div className='wt-card-page' data-wt='debug-page'>
      <section className='wt-card-sec'>
        <Kicker as='h3'>When something does not work</Kicker>
        <p className='wt-card-p'>This browser notes down what happens to its connections. Copy that into a message to whoever helps you. It stays on this device until you do, and the relay server’s username and password are left out.</p>
        <DebugLogActions />
      </section>
      <section className='wt-card-sec wt-card-hair'>
        <Kicker as='h3'>This network</Kicker>
        <p className='wt-card-p'>How it hands out addresses, and whether a direct link can work from here.</p>
        <NetworkCheck />
      </section>
    </div>
  );
}

export { DebugTab };
