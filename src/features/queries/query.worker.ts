import { execute } from './queryExecute';
import { memberships, type Entry, type Query } from './query';
let entries = new Map<string, Entry>(),
  index = memberships(entries);
self.onmessage = async ({
  data,
}: {
  data: { entries?: Map<string, Entry>; query?: Query; serial: number };
}) => {
  if (data.entries) {
    entries = data.entries;
    index = memberships(entries);
  }
  if (data.query)
    try {
      self.postMessage({ serial: data.serial, result: await execute(data.query, entries, index) });
    } catch (error) {
      self.postMessage({
        serial: data.serial,
        error: error instanceof Error ? error.message : 'Query failed.',
      });
    }
};
