import { lazy } from 'react';

export const Guestbook = lazy(() =>
  import('./Guestbook').catch(() => ({
    default: () => (
      <section role="alert">
        留言区暂不可用。<button onClick={() => window.location.reload()}>重试</button>
      </section>
    ),
  })),
);
