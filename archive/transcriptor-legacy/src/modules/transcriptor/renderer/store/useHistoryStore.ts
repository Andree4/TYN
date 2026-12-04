import { create } from 'zustand';
import type {
  StoredSegment,
  TranscriptionSession,
  SearchFilters
} from '../../shared/database.types';

export interface DatabaseBridgeAPI {
  getSessions?: () => Promise<TranscriptionSession[]>;
  getSessionSegments?: (sessionId: string) => Promise<StoredSegment[]>;
  deleteSession?: (sessionId: string) => Promise<boolean>;
  searchSegments?: (query: string, filters?: SearchFilters) => Promise<StoredSegment[]>;
}

export interface HistoryState {
  // State
  sessions: TranscriptionSession[];
  activeSessionId: string | null;
  activeSegments: StoredSegment[];
  searchQuery: string;
  searchResults: StoredSegment[];
  isLoading: boolean;

  // Actions
  loadSessions: () => Promise<void>;
  selectSession: (sessionId: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  search: (query: string) => Promise<void>;
  clearSearch: () => void;
}

const getDatabaseApi = (): DatabaseBridgeAPI | null => {
  if (typeof window !== 'undefined') {
    const api = (window as unknown as { tynAPI?: { database?: DatabaseBridgeAPI } })?.tynAPI?.database;
    if (api) return api;
  }
  return null;
};

export const useHistoryStore = create<HistoryState>((set, _get) => ({
  sessions: [],
  activeSessionId: null,
  activeSegments: [],
  searchQuery: '',
  searchResults: [],
  isLoading: false,

  loadSessions: async (): Promise<void> => {
    set({ isLoading: true });
    const dbApi = getDatabaseApi();

    if (dbApi?.getSessions) {
      try {
        const sessions = await dbApi.getSessions();
        set({ sessions: sessions || [], isLoading: false });
      } catch (err) {
        console.error('Failed to load sessions via tynAPI.database:', err);
        set({ isLoading: false });
      }
    } else {
      set({ isLoading: false });
    }
  },

  selectSession: async (sessionId: string): Promise<void> => {
    set({ activeSessionId: sessionId, isLoading: true });
    const dbApi = getDatabaseApi();

    if (dbApi?.getSessionSegments) {
      try {
        const segments = await dbApi.getSessionSegments(sessionId);
        set({ activeSegments: segments || [], isLoading: false });
      } catch (err) {
        console.error('Failed to get session segments via tynAPI.database:', err);
        set({ activeSegments: [], isLoading: false });
      }
    } else {
      set({ activeSegments: [], isLoading: false });
    }
  },

  deleteSession: async (sessionId: string): Promise<void> => {
    const dbApi = getDatabaseApi();

    if (dbApi?.deleteSession) {
      try {
        await dbApi.deleteSession(sessionId);
      } catch (err) {
        console.error('Failed to delete session via tynAPI.database:', err);
      }
    }

    set((state) => {
      const updatedSessions = state.sessions.filter((s) => s.id !== sessionId);
      const isCurrentActive = state.activeSessionId === sessionId;

      return {
        sessions: updatedSessions,
        ...(isCurrentActive ? { activeSessionId: null, activeSegments: [] } : {})
      };
    });
  },

  search: async (query: string): Promise<void> => {
    set({ searchQuery: query });

    if (!query || !query.trim()) {
      set({ searchResults: [], isLoading: false });
      return;
    }

    set({ isLoading: true });
    const dbApi = getDatabaseApi();

    if (dbApi?.searchSegments) {
      try {
        const results = await dbApi.searchSegments(query);
        set({ searchResults: results || [], isLoading: false });
      } catch (err) {
        console.error('Failed to search segments via tynAPI.database:', err);
        set({ searchResults: [], isLoading: false });
      }
    } else {
      set({ searchResults: [], isLoading: false });
    }
  },

  clearSearch: (): void => {
    set({ searchQuery: '', searchResults: [] });
  }
}));

export default useHistoryStore;
