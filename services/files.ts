import * as DocumentPicker from 'expo-document-picker';
// Usamos la API legacy para evitar avisos deprecados en SDK 54.
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

export type TrackFile = {
  id: string;
  name: string;
  uri: string;
  title?: string;
  artist?: string;
  album?: string;
};

const LIBRARY_DIR = `${FileSystem.documentDirectory}tracks`;

export async function ensureLibraryDir() {
  if (Platform.OS === 'web') {
    throw new Error('El acceso al sistema de archivos no está disponible en web con Expo.');
  }
  const info = await FileSystem.getInfoAsync(LIBRARY_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(LIBRARY_DIR, { intermediates: true });
  }
  return LIBRARY_DIR;
}

function toTrack(path: FileSystem.FileInfo & { uri: string }): TrackFile | null {
  if (!path.isDirectory) {
    const name = path.uri.split('/').pop() ?? 'track.mp3';
    return { id: path.uri, name, uri: path.uri, ...extractMeta(name) };
  }
  return null;
}

export async function listSavedTracks(): Promise<TrackFile[]> {
  if (Platform.OS === 'web') {
    throw new Error('Esta función solo está disponible en dispositivos/emuladores (no web).');
  }
  await ensureLibraryDir();
  const items = await FileSystem.readDirectoryAsync(LIBRARY_DIR);
  const tracks: TrackFile[] = [];
  for (const name of items) {
    const uri = `${LIBRARY_DIR}/${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && !info.isDirectory) {
      tracks.push({ id: uri, name, uri });
    }
  }
  return tracks;
}

function ensureExtension(name: string) {
  if (name.includes('.')) return name;
  return `${name}.mp3`;
}

async function uniqueDestination(name: string) {
  const baseName = ensureExtension(name);
  let candidate = `${LIBRARY_DIR}/${baseName}`;
  let counter = 1;
  while ((await FileSystem.getInfoAsync(candidate)).exists) {
    const [plain, ext] = baseName.split(/\.(?=[^.]+$)/);
    candidate = `${LIBRARY_DIR}/${plain}-${counter}.${ext ?? 'mp3'}`;
    counter += 1;
  }
  return candidate;
}

export async function importTracks(): Promise<TrackFile[]> {
  if (Platform.OS === 'web') {
    throw new Error('Importar archivos locales no es compatible en web; abre la app en Expo Go o un emulador.');
  }
  await ensureLibraryDir();
  const result = await DocumentPicker.getDocumentAsync({
    // Ampliamos tipos en iOS para permitir cualquier archivo si el UTI no es detectado.
    type: Platform.select({
      ios: ['public.audio', 'public.audiovisual-content', '*/*'],
      android: 'audio/*',
      default: '*/*',
    }),
    multiple: true,
    // En iOS con iCloud, copiar a caché garantiza que el archivo esté local.
    copyToCacheDirectory: true,
  });

  if (result.canceled) return [];

  // Newer API returns assets array.
  const assets = ('assets' in result ? result.assets : [result]);
  const imported: TrackFile[] = [];

  for (const asset of assets) {
    const name = asset.name ?? 'track.mp3';
    const destination = await uniqueDestination(name);
    const source = asset.fileCopyUri ?? asset.uri;
    if (source) {
      await FileSystem.copyAsync({ from: source, to: destination });
      const baseName = destination.split('/').pop() ?? name;
      imported.push({
        id: destination,
        name: baseName,
        uri: destination,
        ...extractMeta(baseName),
      });
    }
  }

  return imported;
}

export function extractMeta(name: string) {
  const withoutExt = name.replace(/\.[^/.]+$/, '');
  // Heurística: "Artista - Título" o "Artista - Álbum - Título".
  const parts = withoutExt.split(' - ').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    return { title: parts[0] };
  }
  if (parts.length === 2) {
    return { artist: parts[0], title: parts[1] };
  }
  if (parts.length >= 3) {
    return { artist: parts[0], album: parts[1], title: parts.slice(2).join(' - ') };
  }
  return {};
}
