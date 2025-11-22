import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  configureAudio,
  getCurrentUri,
  loadAndPlay,
  pause,
  play,
  seekTo,
  stop as stopAudio,
  subscribe,
  setLooping,
} from '@/services/audio';
import { TrackFile, extractMeta, importTracks, listSavedTracks } from '@/services/files';

type PlayerState = {
  tracks: TrackFile[];
  currentIndex: number | null;
  isPlaying: boolean;
  position: number;
  duration: number;
  loading: boolean;
  error?: string;
  shuffle: boolean;
  repeatOne: boolean;
  manualOrder: Record<string, number>;
  hydrate: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  importLibrary: () => Promise<void>;
  playById: (id: string) => Promise<void>;
  togglePlay: () => Promise<void>;
  playNext: () => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (positionMillis: number) => Promise<void>;
  stop: () => Promise<void>;
  toggleShuffle: () => void;
  toggleRepeatOne: () => Promise<void>;
  bumpOrder: (id: string, delta: number) => Promise<void>;
  removeTrack: (id: string) => Promise<void>;
};

let audioConfigured = false;
let unsubscribeStatus: (() => void) | null = null;

async function ensureAudioConfigured() {
  if (!audioConfigured) {
    await configureAudio();
    audioConfigured = true;
  }
  if (!unsubscribeStatus) {
    unsubscribeStatus = subscribe((status) => {
      usePlayerStore.setState({
        isPlaying: status.isPlaying,
        position: status.positionMillis ?? 0,
        duration: status.durationMillis ?? 0,
      });
      if (status.didJustFinish) {
        // Autoplay siguiente pista.
        void usePlayerStore.getState().playNext();
      }
    });
  }
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  tracks: [],
  currentIndex: null,
  isPlaying: false,
  position: 0,
  duration: 0,
  loading: false,
  error: undefined,
  shuffle: false,
  repeatOne: false,
  manualOrder: {},

  hydrate: async () => {
    try {
      set({ loading: true });
      await ensureAudioConfigured();
      const [tracks, orderJson] = await Promise.all([
        listSavedTracks(),
        AsyncStorage.getItem('manualOrder'),
      ]);
      const manualOrder = orderJson ? JSON.parse(orderJson) : {};
      set({ tracks, manualOrder, loading: false });
    } catch (error) {
      set({ loading: false, error: String(error) });
    }
  },

  refreshLibrary: async () => {
    try {
      set({ loading: true });
      const tracks = (await listSavedTracks()).map((t) => ({
        ...t,
        ...extractMeta(t.name),
      }));
      set({ tracks, loading: false, error: undefined });
    } catch (error) {
      set({ loading: false, error: String(error) });
    }
  },

  importLibrary: async () => {
    try {
      set({ loading: true });
      const imported = await importTracks();
      if (imported.length === 0) {
        set({ loading: false });
        return;
      }
      set((state) => ({
        tracks: [...state.tracks, ...imported.map((t) => ({ ...t, ...extractMeta(t.name) }))],
        loading: false,
        error: undefined,
      }));
    } catch (error) {
      set({ loading: false, error: String(error) });
    }
  },

  playById: async (id: string) => {
    const { tracks } = get();
    const idx = tracks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    try {
      await ensureAudioConfigured();
      const repeatOne = get().repeatOne;
      set({ currentIndex: idx, isPlaying: true, position: 0, error: undefined });
      await loadAndPlay(tracks[idx].uri, repeatOne);
    } catch (e) {
      set({ error: `No se pudo reproducir: ${String(e)}` });
    }
  },

  togglePlay: async () => {
    const { currentIndex, tracks, isPlaying } = get();
    if (currentIndex === null) {
      if (tracks.length === 0) return;
      await get().playById(tracks[0].id);
      return;
    }
    if (isPlaying) {
      await pause();
      set({ isPlaying: false });
    } else {
      const currentUri = getCurrentUri();
      if (!currentUri) {
        await get().playById(tracks[currentIndex].id);
        return;
      }
      await play();
      set({ isPlaying: true });
    }
  },

  playNext: async () => {
    const { tracks, currentIndex, shuffle } = get();
    if (tracks.length === 0) return;
    let nextIndex: number;
    if (shuffle) {
      if (tracks.length === 1) {
        nextIndex = 0;
      } else {
        do {
          nextIndex = Math.floor(Math.random() * tracks.length);
        } while (nextIndex === currentIndex);
      }
    } else {
      nextIndex = currentIndex === null ? 0 : (currentIndex + 1) % tracks.length;
    }
    await get().playById(tracks[nextIndex].id);
  },

  playPrev: async () => {
    const { tracks, currentIndex, shuffle } = get();
    if (tracks.length === 0) return;
    let prevIndex: number;
    if (shuffle) {
      if (tracks.length === 1) {
        prevIndex = 0;
      } else {
        do {
          prevIndex = Math.floor(Math.random() * tracks.length);
        } while (prevIndex === currentIndex);
      }
    } else {
      prevIndex =
        currentIndex === null
          ? 0
          : (currentIndex - 1 + tracks.length) % tracks.length;
    }
    await get().playById(tracks[prevIndex].id);
  },

  seek: async (positionMillis: number) => {
    await seekTo(positionMillis);
    set({ position: positionMillis });
  },

  stop: async () => {
    await stopAudio();
    set({ isPlaying: false, position: 0 });
  },

  toggleShuffle: () => {
    set((state) => ({ shuffle: !state.shuffle }));
  },

  toggleRepeatOne: async () => {
    const repeatOne = !get().repeatOne;
    set({ repeatOne });
    await setLooping(repeatOne);
  },

  bumpOrder: async (id: string, delta: number) => {
    const manualOrder = { ...(get().manualOrder || {}) };
    const current = manualOrder[id] ?? 0;
    manualOrder[id] = current + delta;
    set({ manualOrder });
    await AsyncStorage.setItem('manualOrder', JSON.stringify(manualOrder));
  },

  removeTrack: async (id: string) => {
    set((state) => {
      const tracks = state.tracks.filter((t) => t.id !== id);
      let currentIndex = state.currentIndex;
      if (currentIndex !== null) {
        const removedIdx = state.tracks.findIndex((t) => t.id === id);
        if (removedIdx !== -1) {
          if (removedIdx < currentIndex) {
            currentIndex = currentIndex - 1;
          } else if (removedIdx === currentIndex) {
            currentIndex = null;
          }
        }
      }
      const manualOrder = { ...(state.manualOrder || {}) };
      delete manualOrder[id];
      return { tracks, currentIndex, manualOrder };
    });
    await AsyncStorage.setItem('manualOrder', JSON.stringify(get().manualOrder));
  },
}));
