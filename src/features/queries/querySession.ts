import type { Entry, Query, Result } from './query';

// Keep the catalogue, service indexes and large route files in the same worker
// across edits. Closing the builder cancels only a pending request.
export class QuerySession {
  private worker: Worker | null = null;
  private serial = 0;
  private pending = false;
  constructor(private entries: Map<string, Entry>) {}
  cancel() {
    if (this.pending) this.dispose();
  }
  dispose() {
    this.serial++;
    this.pending = false;
    this.worker?.terminate();
    this.worker = null;
  }
  run(query: Query, done: (r: Result) => void, failed: (message: string) => void) {
    if (this.pending) return;
    const serial = ++this.serial;
    this.pending = true;
    try {
      if (!this.worker) {
        this.worker = new Worker(new URL('./query.worker.ts', import.meta.url), { type: 'module' });
        this.worker.postMessage({ entries: this.entries });
      }
      this.worker.onmessage = ({ data }) => {
        if (data.serial !== serial || this.serial !== serial) return;
        this.pending = false;
        if (data.error) failed(data.error);
        else done(data.result);
      };
      this.worker.onerror = () => {
        this.dispose();
        failed('Unable to execute query.');
      };
      this.worker.postMessage({ serial, query });
    } catch {
      this.dispose();
      failed('Unable to start query.');
    }
  }
}
