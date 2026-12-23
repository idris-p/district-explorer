import { useEffect, useState, useMemo, useCallback } from 'react';
export function useDataset<T>(url: string, check: (data: T) => T) {
  const [data, setData] = useState<T>(),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetch(url, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(check)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted && e.name !== 'AbortError')
          setError('Unable to load this dataset.');
      });
    return () => controller.abort();
  }, [url, check, attempt]);
  const retry = useCallback(() => setAttempt((x) => x + 1), []);
  return useMemo(() => ({ data, error, retry }), [data, error, retry]);
}
