/** Which relay server the room I am in was entered with: a saved one counts from the next time the connections are made. */
import type { RelaySetting, RelaySettings } from '@theclearsky/easy-peer-room';

function createRelayUse(settings: Pick<RelaySettings, 'savedRelay' | 'relayServers'>) {
  let inUse: RelaySetting | null = null;
  const listeners = new Set<() => void>();
  return {
    /** For the room: asked every time it makes its connections. */
    servers() {
      const servers = settings.relayServers();
      inUse = servers.length > 0 ? settings.savedRelay() : null;
      for (const listener of listeners) listener();
      return servers;
    },
    getSnapshot: () => inUse,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export { createRelayUse };
