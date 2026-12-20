import type { RouteObject } from 'react-router';
import { Navigate } from 'react-router';
import { App } from './App';

const routes: RouteObject[] = [
  { path: '/', element: <App /> },
  // A shared room link opens that room's door.
  { path: '/room/:code', element: <App /> },
  // Any other address, such as a link that lost a piece on its way.
  { path: '*', element: <Navigate to="/" replace /> },
];

export { routes };
