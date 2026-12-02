import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Providers } from '@/app/providers';
import { router } from '@/app/router';
import { envError } from '@/lib/env';
import './index.css';

function MissingConfig() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md rounded-xl border bg-card p-6 text-sm">
        <h1 className="mb-2 text-lg font-semibold">StudySphere isn't configured</h1>
        <p className="text-muted-foreground">{envError}</p>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {envError ? (
      <MissingConfig />
    ) : (
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    )}
  </StrictMode>,
);
