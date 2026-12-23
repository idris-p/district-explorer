// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi } from 'vitest';
import { useDataset } from './useDataset';
it('retries a failed dataset, preserves its identity on rerender and ignores stale responses', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  let finish!: (r: Response) => void;
  const delayed = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetcher = vi
    .fn()
    .mockReturnValueOnce(delayed)
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true, json: async () => 42 });
  vi.stubGlobal('fetch', fetcher);
  let current!: ReturnType<typeof useDataset<number>>;
  const check = (n: number) => n;
  function Probe({ url }: { url: string }) {
    current = useDataset(url, check);
    return null;
  }
  const render = async (url: string) => {
    await act(async () => root.render(<Probe url={url} />));
  };
  try {
    await render('old');
    await render('new');
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
    expect(current.error).toBeTruthy();
    await act(async () => current.retry());
    expect(current.data).toBe(42);
    expect(current.error).toBe('');
    const loaded = current;
    await act(async () => finish(new Response('17')));
    await render('new');
    expect(current).toBe(loaded);
    expect(fetcher).toHaveBeenCalledTimes(3);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
