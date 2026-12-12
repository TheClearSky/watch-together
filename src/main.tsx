import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router';
import { routes } from './routes';
import { captureConsole } from './debuglog/log';
import { DebugLogButton } from './debuglog/DebugLogButton';
import './index.css';

// Field-test logging (2026-12-12): console + connection events into one
// buffer; the TEMPORARY 🐞 button copies it. Remove both lines to drop it.
captureConsole();

// Hash routing: GitHub Pages has no SPA fallback, and a room link
// (`…/watch-together/#/room/lunar-otter-4821`) must open the app, not a 404.
// Invite links shared where a #fragment may be dropped (Facebook) use
// `?room=<code>`: turn that into the hash route before the router starts.
const roomParam = new URLSearchParams(location.search).get('room');
if (roomParam && !location.hash) {
  history.replaceState(null, '', `${location.pathname}#/room/${encodeURIComponent(roomParam)}`);
}

const root = createRoot(document.getElementById('root')!);

// Hidden network check (`…/watch-together/?netprobe`): measures this
// network's NAT for the serverless direct-link research. Its own lazy chunk.
if (new URLSearchParams(location.search).has('netprobe')) {
  void import('./netprobe/NetProbe').then(({ NetProbe }) =>
    root.render(
      <StrictMode>
        <NetProbe />
        <DebugLogButton />
      </StrictMode>,
    ),
  );
} else {
  const router = createHashRouter(routes);
  root.render(
    <StrictMode>
      <RouterProvider router={router} />
      <DebugLogButton />
    </StrictMode>,
  );
}
