import { createHashRouter, Navigate } from 'react-router';

import { RootLayout } from './app/layout/root';
import { HomePage } from './app/pages/home';
import { HistoryPage } from './app/pages/history';
import { QueuePage } from './app/pages/queue';
import { SettingsPage } from './app/pages/settings';

export const routes = createHashRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'queue',
        element: <QueuePage />,
      },
      {
        path: 'history',
        element: <HistoryPage />,
      },
      {
        path: 'settings',
        element: <SettingsPage />,
      },
      {
        path: '*',
        element: <Navigate to="/" replace />,
      },
    ],
  },
]);
