import './index.css';

import { RouterProvider } from 'react-router';

import { AppProvider } from './app/providers/app-provider';
import { DownloadProvider } from './app/providers/download-provider';
import { QueueFlightProvider } from './app/providers/queue-flight-provider';
import { routes } from './routes';

export function App() {
  return (
    <AppProvider>
      <QueueFlightProvider>
        <DownloadProvider>
          <RouterProvider router={routes} />
        </DownloadProvider>
      </QueueFlightProvider>
    </AppProvider>
  );
}
