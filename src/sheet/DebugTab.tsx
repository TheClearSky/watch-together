import { DebugLogActions } from '../debuglog/DebugLogButton';

/** For when a room will not connect. */
function DebugTab() {
  return (
    <div className='wt-card-page wt-card-sec'>
      <p className='wt-card-p'>What this browser noted down about its connections. Copy it into a message when something does not work; it stays on this device until you do.</p>
      <DebugLogActions />
    </div>
  );
}

export { DebugTab };
