import type { InvokeHandler } from '../../../../platform/contracts/module';
import type { TranscriptorRuntime } from '../runtime';
import { exportSegments } from '../database/format-exporters';

export function historyHandlers(runtime: TranscriptorRuntime): Record<string, InvokeHandler> {
  return {
    'db:get-sessions': (_event, limit = 50, offset = 0) => {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 || !Number.isSafeInteger(offset) || offset < 0)
        throw new Error('Invalid pagination');
      return runtime.database.listSessions(limit, offset);
    },
    'db:get-session': (_event, id) => runtime.database.getSession(id),
    'db:get-session-segments': (_event, id) => runtime.database.getSessionSegments(id),
    'db:delete-session': (_event, id) => runtime.database.deleteSession(id),
    'db:search-segments': (_event, query, filters) => {
      if (typeof query !== 'string' || query.length > 10000) throw new Error('Invalid search');
      return runtime.database.searchSegments(query, filters);
    },
    'db:export-session': (_event, id, format) => exportSegments(runtime.database.getSessionSegments(id), format)
  };
}
