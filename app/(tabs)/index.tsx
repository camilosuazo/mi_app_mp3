import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Easing,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import Ionicons from '@expo/vector-icons/Ionicons';

import { usePlayerStore } from '@/store/player';
import type { TrackFile } from '@/services/files';

const formatTime = (millis: number) => {
  const totalSeconds = Math.max(0, Math.floor(millis / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(minutes)}:${pad(seconds)}`;
};

const parseTitleParts = (track: TrackFile) => {
  const base = track.title || track.name || '';
  const match = base.match(/^(\d+)[\s._-]+(.+)$/);
  let order: number | undefined;
  let rest = base;
  if (match) {
    order = parseInt(match[1], 10);
    rest = match[2];
  }
  const pieces = rest.split(' - ').map((p) => p.trim());
  let title = rest;
  let artist = track.artist;
  if (pieces.length === 2) {
    [title, artist] = pieces;
  }
  return { order, title, artist };
};

const sortTracks = (tracks: TrackFile[]) => {
  const normalize = (name?: string) => {
    if (!name) return '';
    return name.replace(/^\d+\.?\s*/, '').toLowerCase();
  };
  return [...tracks].sort((a, b) => {
    const pa = parseTitleParts(a);
    const pb = parseTitleParts(b);
    if (pa.order !== undefined && pb.order !== undefined && pa.order !== pb.order) {
      return pa.order - pb.order;
    }
    if (pa.order !== undefined && pb.order === undefined) return -1;
    if (pa.order === undefined && pb.order !== undefined) return 1;
    const na = normalize(pa.title || a.title || a.name);
    const nb = normalize(pb.title || b.title || b.name);
    if (na < nb) return -1;
    if (na > nb) return 1;
    return 0;
  });
};

export default function HomeScreen() {
  const [section, setSection] = useState<'canciones' | 'artistas' | 'albumes' | 'playlists'>(
    'canciones'
  );
  const [selectedGroup, setSelectedGroup] = useState<{
    type: 'artist' | 'album' | 'playlist';
    label: string;
    tracks: TrackFile[];
  } | null>(null);
  const {
    tracks,
    currentIndex,
    isPlaying,
    position,
    duration,
    loading,
    error,
    hydrate,
    importLibrary,
    refreshLibrary,
    playById,
    togglePlay,
    playNext,
    playPrev,
    seek,
    stop,
    shuffle,
    repeatOne,
    toggleShuffle,
    toggleRepeatOne,
    manualOrder,
    bumpOrder,
    removeTrack,
  } = usePlayerStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (isPlaying) {
      const loop = Animated.loop(
        Animated.timing(rotation, {
          toValue: 1,
          duration: 4000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      loop.start();
      return () => loop.stop();
    } else {
      rotation.stopAnimation();
      rotation.setValue(0);
    }
  }, [isPlaying, rotation]);

  const rotateStyle = {
    transform: [
      {
        rotate: rotation.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', '360deg'],
        }),
      },
    ],
  };

  const currentTrack = useMemo(
    () => (currentIndex !== null ? tracks[currentIndex] : undefined),
    [currentIndex, tracks]
  );

  const groupedByArtist = useMemo(() => {
    const map: Record<string, TrackFile[]> = {};
    tracks.forEach((t) => {
      const artist = t.artist || 'Artista desconocido';
      if (!map[artist]) map[artist] = [];
      map[artist].push(t);
    });
    return map;
  }, [tracks]);

  const groupedByAlbum = useMemo(() => {
    const map: Record<string, TrackFile[]> = {};
    tracks.forEach((t) => {
      const album = t.album || 'Álbum desconocido';
      if (!map[album]) map[album] = [];
      map[album].push(t);
    });
    return map;
  }, [tracks]);

  const playlists = useMemo(() => {
    return [
      { id: 'all', name: 'Todas las canciones', count: tracks.length, tracks },
      { id: 'recent', name: 'Recientes', count: Math.min(tracks.length, 5), tracks: tracks.slice(-5) },
    ];
  }, [tracks]);

  const playFirst = (arr: TrackFile[]) => {
    if (arr.length === 0) return;
    void playById(arr[0].id);
  };

  const bumpTrack = (id: string, delta: number) => {
    void bumpOrder(id, delta);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.backgroundGlow} />
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.badge}>Local player</Text>
            <Text style={styles.title}>SuMusic · Tu música, sin conexión</Text>
            <Text style={styles.helper}>
              Importa MP3 desde Archivos y mantenlos en la app. Reproducción continua, incluso con la
              pantalla apagada.
            </Text>
          </View>
          <View style={styles.logoBubble}>
            <Text style={styles.logoText}>♪</Text>
          </View>
        </View>

        <View style={styles.menuRow}>
          {[
            { key: 'canciones', label: 'Canciones' },
            { key: 'artistas', label: 'Artistas' },
            { key: 'albumes', label: 'Álbumes' },
            { key: 'playlists', label: 'Playlists' },
          ].map((item) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuChip, section === item.key && styles.menuChipActive]}
              onPress={() => setSection(item.key as typeof section)}>
              <Text
                style={[styles.menuChipText, section === item.key && styles.menuChipTextActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.primaryButton} onPress={() => void importLibrary()}>
            <Text style={styles.primaryButtonText}>Importar canciones</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => void refreshLibrary()}>
            <Text style={styles.secondaryButtonText}>Refrescar</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.metaText}>{tracks.length} pistas guardadas</Text>

        {loading && (
          <View style={styles.loading}>
            <ActivityIndicator color="#1B74FF" />
            <Text style={styles.muted}>Procesando...</Text>
          </View>
        )}
        {error && <Text style={styles.error}>Error: {error}</Text>}

        {selectedGroup ? (
          <View style={styles.groupDetail}>
            <View style={styles.groupDetailHeader}>
              <TouchableOpacity onPress={() => setSelectedGroup(null)} style={styles.backButton}>
                <Ionicons name="chevron-back" size={18} color="#E5E7EB" />
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={styles.groupTitle}>{selectedGroup.label}</Text>
                <Text style={styles.groupMeta}>
                  {selectedGroup.tracks.length} canciones · {selectedGroup.type}
                </Text>
              </View>
            </View>
          <FlatList
            data={sortTracks(selectedGroup.tracks, manualOrder)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => {
              const active = currentTrack?.id === item.id;
              return (
                  <TouchableOpacity
                    style={[styles.trackRow, active && styles.trackRowActive]}
                    onPress={() => void playById(item.id)}>
                    <View style={styles.trackLeft}>
                      <View style={[styles.trackBadge, active && styles.trackBadgeActive]}>
                        <Text
                          style={[styles.trackBadgeText, active && styles.trackBadgeTextActive]}>
                          {index + 1}
                        </Text>
                      </View>
                      <View style={styles.trackInfo}>
                        <Text style={[styles.trackName, active && styles.trackNameActive]}>
                          {item.title || item.name}
                        </Text>
                        <Text style={styles.playHint}>{item.artist || 'Artista desconocido'}</Text>
                      </View>
                    </View>
                    <View style={styles.rowActions}>
                      <TouchableOpacity onPress={() => void playById(item.id)}>
                        <Ionicons
                          name="play-circle"
                          size={18}
                          color={active ? '#1B74FF' : '#94A3B8'}
                        />
                      </TouchableOpacity>
                      <View style={styles.orderButtons}>
                        <TouchableOpacity style={styles.orderChip} onPress={() => bumpTrack(item.id, -1)}>
                          <Ionicons name="arrow-up" size={14} color="#E5E7EB" />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.orderChip} onPress={() => bumpTrack(item.id, 1)}>
                          <Ionicons name="arrow-down" size={14} color="#E5E7EB" />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.deleteChip} onPress={() => removeTrack(item.id)}>
                          <Ionicons name="trash" size={14} color="#F87171" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        ) : section === 'canciones' ? (
          <FlatList
            data={sortTracks(tracks, manualOrder)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>Aún no hay canciones importadas.</Text>}
            renderItem={({ item, index }) => {
              const active = currentTrack?.id === item.id;
              return (
                <TouchableOpacity
                  style={[styles.trackRow, active && styles.trackRowActive]}
                  onPress={() => void playById(item.id)}>
                  <View style={styles.trackLeft}>
                    <View style={[styles.trackBadge, active && styles.trackBadgeActive]}>
                      <Text style={[styles.trackBadgeText, active && styles.trackBadgeTextActive]}>
                        {index + 1}
                      </Text>
                    </View>
                    <View style={styles.trackInfo}>
                      <Text style={[styles.trackName, active && styles.trackNameActive]}>
                        {item.title || item.name}
                      </Text>
                      <Text style={styles.playHint}>
                        {item.artist || 'Sin artista'} · {item.album || 'Sin álbum'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.rowActions}>
                    <Ionicons name="play-circle" size={18} color={active ? '#1B74FF' : '#94A3B8'} />
                    <View style={styles.orderButtons}>
                      <TouchableOpacity style={styles.orderChip} onPress={() => bumpTrack(item.id, -1)}>
                        <Ionicons name="arrow-up" size={14} color="#E5E7EB" />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.orderChip} onPress={() => bumpTrack(item.id, 1)}>
                        <Ionicons name="arrow-down" size={14} color="#E5E7EB" />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.deleteChip} onPress={() => removeTrack(item.id)}>
                        <Ionicons name="trash" size={14} color="#F87171" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        ) : section === 'artistas' ? (
          <FlatList
            data={Object.entries(groupedByArtist)}
            keyExtractor={([artist]) => artist}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>No hay artistas disponibles.</Text>}
            renderItem={({ item: [artist, items] }) => (
              <TouchableOpacity
                style={styles.groupCard}
                onPress={() => setSelectedGroup({ type: 'artist', label: artist, tracks: items })}>
                <View style={styles.groupHeader}>
                  <View style={styles.groupIcon}>
                    <Ionicons name="person" size={18} color="#1B74FF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupTitle}>{artist}</Text>
                    <Text style={styles.groupMeta}>{items.length} canciones</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </View>
              </TouchableOpacity>
            )}
          />
        ) : section === 'albumes' ? (
          <FlatList
            data={Object.entries(groupedByAlbum)}
            keyExtractor={([album]) => album}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>No hay álbumes disponibles.</Text>}
            renderItem={({ item: [album, items] }) => (
              <TouchableOpacity
                style={styles.groupCard}
                onPress={() => setSelectedGroup({ type: 'album', label: album, tracks: items })}>
                <View style={styles.groupHeader}>
                  <View style={styles.groupIcon}>
                    <Ionicons name="albums" size={18} color="#1B74FF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupTitle}>{album}</Text>
                    <Text style={styles.groupMeta}>{items.length} canciones</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </View>
              </TouchableOpacity>
            )}
          />
        ) : (
          <FlatList
            data={playlists}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.muted}>No hay playlists.</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.groupCard}
                onPress={() => setSelectedGroup({ type: 'playlist', label: item.name, tracks: item.tracks })}>
                <View style={styles.groupHeader}>
                  <View style={styles.groupIcon}>
                    <Ionicons name="musical-notes" size={18} color="#1B74FF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupTitle}>{item.name}</Text>
                    <Text style={styles.groupMeta}>{item.count} canciones</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </View>
              </TouchableOpacity>
            )}
          />
        )}

        <View style={styles.playerCard}>
          <View style={styles.nowRow}>
            <Animated.View style={[styles.discWrap, rotateStyle]}>
              <View style={styles.disc} />
              <View style={styles.discHole} />
              <View style={styles.discHighlight} />
            </Animated.View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nowLabel}>Reproduciendo</Text>
              <Text style={styles.nowPlaying} numberOfLines={1}>
                {currentTrack ? currentTrack.name : 'Nada en reproducción'}
              </Text>
              <Text style={styles.nowSub}>
                {isPlaying ? 'En curso' : currentTrack ? 'Pausado' : 'Importa una canción'}
              </Text>
            </View>
          </View>

          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={duration > 0 ? duration : 1}
            value={Math.min(position, duration || 1)}
            minimumTrackTintColor="#1B74FF"
            maximumTrackTintColor="#334155"
            thumbTintColor="#1B74FF"
            onSlidingComplete={(val) => void seek(val)}
            disabled={!currentTrack}
          />
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatTime(position)}</Text>
            <Text style={styles.timeText}>{formatTime(duration)}</Text>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              style={[styles.controlButton, shuffle && styles.controlActive]}
              onPress={() => toggleShuffle()}>
              <Ionicons name="shuffle" size={18} color="#E5E7EB" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.controlButton} onPress={() => void playPrev()}>
              <Ionicons name="play-skip-back" size={18} color="#E5E7EB" />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.controlButton, styles.controlPrimary]} onPress={() => void togglePlay()}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={20} color="#0B0F1A" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.controlButton} onPress={() => void stop()}>
              <Ionicons name="stop" size={18} color="#E5E7EB" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.controlButton} onPress={() => void playNext()}>
              <Ionicons name="play-skip-forward" size={18} color="#E5E7EB" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.controlButton, repeatOne && styles.controlActive]}
              onPress={() => void toggleRepeatOne()}>
              <Ionicons name="repeat" size={18} color="#E5E7EB" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#050911',
  },
  backgroundGlow: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 360,
    height: 360,
    backgroundColor: '#1B74FF22',
    borderRadius: 360,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  badge: {
    color: '#1B74FF',
    fontWeight: '700',
    marginBottom: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#E5E7EB',
  },
  helper: {
    color: '#9CA3AF',
    fontSize: 14,
    marginTop: 4,
    maxWidth: 300,
  },
  menuRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  menuChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#111827',
  },
  menuChipActive: {
    backgroundColor: '#1B74FF22',
    borderColor: '#1B74FF',
  },
  menuChipText: {
    color: '#9CA3AF',
    fontWeight: '700',
    fontSize: 13,
  },
  menuChipTextActive: {
    color: '#E5E7EB',
  },
  logoBubble: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1B74FF44',
  },
  logoText: {
    color: '#1B74FF',
    fontSize: 22,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: '#1B74FF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: '#1B74FF',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  primaryButtonText: {
    color: '#0B0F1A',
    fontWeight: '800',
    fontSize: 15,
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0F172A',
  },
  secondaryButtonText: {
    color: '#E5E7EB',
    fontWeight: '700',
  },
  metaText: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  muted: {
    color: '#94A3B8',
  },
  error: {
    color: '#F87171',
  },
  list: {
    gap: 10,
    paddingBottom: 12,
  },
  groupCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#111827',
    gap: 4,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  groupIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#0B1221',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupTitle: {
    color: '#E5E7EB',
    fontWeight: '800',
    fontSize: 16,
  },
  groupMeta: {
    color: '#94A3B8',
    fontSize: 13,
  },
  groupDetail: {
    gap: 8,
  },
  groupDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#111827',
  },
  placeholder: {
    padding: 16,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#111827',
    gap: 4,
  },
  trackRow: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#111827',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trackRowActive: {
    borderColor: '#1B74FF',
    backgroundColor: '#0B1322',
  },
  trackLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  trackBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackBadgeActive: {
    backgroundColor: '#1B74FF33',
  },
  trackBadgeText: {
    color: '#9CA3AF',
    fontWeight: '700',
  },
  trackBadgeTextActive: {
    color: '#1B74FF',
  },
  trackInfo: {
    flex: 1,
    gap: 2,
  },
  trackName: {
    color: '#E2E8F0',
    fontWeight: '700',
  },
  trackNameActive: {
    color: '#1B74FF',
  },
  playHint: {
    color: '#94A3B8',
    fontSize: 12,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderButtons: {
    flexDirection: 'row',
    gap: 6,
    marginLeft: 8,
  },
  orderChip: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#111827',
  },
  deleteChip: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#2A0F12',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#7F1D1D',
  },
  playerCard: {
    backgroundColor: '#0B1322',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    marginBottom: 6,
  },
  nowRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  discWrap: {
    width: 62,
    height: 62,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#1B74FF',
  },
  discHole: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0B1322',
    borderWidth: 2,
    borderColor: '#1B74FF',
  },
  discHighlight: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    borderTopWidth: 2,
    borderColor: '#1B74FF55',
  },
  nowLabel: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  nowPlaying: {
    color: '#E2E8F0',
    fontWeight: '800',
  },
  nowSub: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  slider: {
    width: '100%',
    marginTop: 6,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: {
    color: '#94A3B8',
    fontSize: 12,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  controlButton: {
    width: 52,
    height: 44,
    backgroundColor: '#111827',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  controlPrimary: {
    backgroundColor: '#1B74FF',
    borderColor: '#1B74FF',
  },
  controlActive: {
    borderColor: '#1B74FF',
    backgroundColor: '#1B74FF22',
  },
  controlLabel: {
    color: '#E5E7EB',
    fontWeight: '800',
    fontSize: 16,
  },
});
