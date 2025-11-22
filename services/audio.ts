import {
  Audio,
  AVPlaybackStatus,
  AVPlaybackStatusSuccess,
  InterruptionModeAndroid,
  InterruptionModeIOS,
} from 'expo-av';

type StatusListener = (status: AVPlaybackStatusSuccess) => void;

let sound: Audio.Sound | null = null;
let currentUri: string | null = null;
const listeners = new Set<StatusListener>();

const PROGRESS_UPDATE_MS = 400;

export async function configureAudio() {
  // Basic audio configuration so it plays in silent mode on iOS.
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    staysActiveInBackground: true,
    shouldDuckAndroid: true,
    playThroughEarpieceAndroid: false,
    interruptionModeIOS: InterruptionModeIOS.DuckOthers,
    interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
  });
}

function notify(status: AVPlaybackStatusSuccess) {
  listeners.forEach((cb) => cb(status));
}

function onStatusUpdate(status: AVPlaybackStatus) {
  if (!status.isLoaded) return;
  notify(status);
}

async function unloadCurrent() {
  if (sound) {
    sound.setOnPlaybackStatusUpdate(null);
    try {
      await sound.unloadAsync();
    } catch {
      // ignore unload errors
    }
    sound = null;
    currentUri = null;
  }
}

export async function loadAndPlay(uri: string, loop = false) {
  await unloadCurrent();
  const instance = new Audio.Sound();
  sound = instance;
  currentUri = uri;
  await instance.loadAsync(
    { uri },
    { shouldPlay: true, progressUpdateIntervalMillis: PROGRESS_UPDATE_MS }
  );
  await instance.setIsLoopingAsync(loop);
  instance.setOnPlaybackStatusUpdate(onStatusUpdate);
}

export async function play() {
  if (!sound) return;
  await sound.playAsync();
}

export async function pause() {
  if (!sound) return;
  await sound.pauseAsync();
}

export async function stop() {
  if (!sound) return;
  await sound.stopAsync();
}

export async function seekTo(positionMillis: number) {
  if (!sound) return;
  await sound.setPositionAsync(positionMillis);
}

export async function setLooping(loop: boolean) {
  if (!sound) return;
  await sound.setIsLoopingAsync(loop);
}

export function subscribe(cb: StatusListener) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function getCurrentStatus() {
  if (!sound) return null;
  const status = await sound.getStatusAsync();
  if (!status.isLoaded) return null;
  return status;
}

export function getCurrentUri() {
  return currentUri;
}

export async function teardown() {
  listeners.clear();
  await unloadCurrent();
}
