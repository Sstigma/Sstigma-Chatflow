const EMULATOR_HOST = '10.0.2.2';
const DEFAULT_PORT = '4000';

function normalizeLocalhost(url) {
  if (!url) {
    return `http://${EMULATOR_HOST}:${DEFAULT_PORT}`;
  }

  return url
    .replace('://localhost', `://${EMULATOR_HOST}`)
    .replace('://127.0.0.1', `://${EMULATOR_HOST}`);
}

export const API_URL = normalizeLocalhost(process.env.EXPO_PUBLIC_API_URL);
export const SOCKET_URL = normalizeLocalhost(process.env.EXPO_PUBLIC_SOCKET_URL || API_URL);
