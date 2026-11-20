import { useEffect, useState } from 'react';

export function useAdminContent<T>(authenticated: boolean, read: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setData(undefined);
    setError('');
    if (!authenticated) return;
    let active = true;
    void read()
      .then((value) => {
        if (active) setData(value);
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [authenticated, read, attempt]);

  return { data, setData, error, retry: () => setAttempt((value) => value + 1) };
}
