import type { FreeLibrarySource } from '../types/jamendo';

export interface JamendoDownloadTarget {
  id: string;
  source?: FreeLibrarySource;
  title: string;
  artistName: string;
  downloadUrl?: string;
  audioUrl?: string;
}

function sanitizeMp3FileName(artistName: string, title: string, id: string): string {
  const cleanPart = (val: string, fallback: string, max: number) =>
    val
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max) || fallback;

  const artist = cleanPart(artistName, 'ANIBEATS Artist', 60);
  const track = cleanPart(title, `track-${id}`, 80);
  return `${artist} - ${track}.mp3`;
}

function isLikelyValidMp3Buffer(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 1024) return false;
  const bytes = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096));

  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 256)))
    .trimStart()
    .toLowerCase();

  if (
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<head') ||
    headText.startsWith('<script') ||
    headText.startsWith('{')
  ) {
    return false;
  }

  // ID3v2 header
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return true;
  }

  // MPEG audio frame sync
  for (let i = 0; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0 && (bytes[i + 1] & 0x06) !== 0) {
      return true;
    }
  }
  return false;
}

function isDirectJamendoMediaUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'jamendo.com' || parsed.hostname.endsWith('.jamendo.com')) &&
      !parsed.pathname.startsWith('/track/')
    );
  } catch {
    return false;
  }
}

async function fetchMp3Buffer(url: string, credentials?: RequestCredentials): Promise<ArrayBuffer> {
  const res = await fetch(url, credentials ? { credentials } : undefined);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  if (!isLikelyValidMp3Buffer(buf)) {
    throw new Error('Response is not valid MP3 audio data');
  }
  return buf;
}

export async function downloadJamendoMp3Track(target: JamendoDownloadTarget): Promise<string> {
  const id = String(target.id ?? '').trim();
  if (!id) {
    throw new Error('Track ID is missing.');
  }

  const isAudius = target.source === 'audius' || id.startsWith('audius:');
  const rawAudiusId = id.replace(/^audius:/, '');

  const candidates: Array<{ url: string; credentials?: RequestCredentials }> = [];

  if (isAudius) {
    if (target.downloadUrl && target.downloadUrl.startsWith('http')) {
      candidates.push({ url: target.downloadUrl });
    }
    if (target.audioUrl && target.audioUrl.startsWith('http') && target.audioUrl !== target.downloadUrl) {
      candidates.push({ url: target.audioUrl });
    }
    candidates.push({
      url: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(rawAudiusId)}/stream?app_name=ANIBEATS`,
    });
  } else {
    const directAudiodownload = isDirectJamendoMediaUrl(target.downloadUrl)
      ? target.downloadUrl
      : `https://prod-1.storage.jamendo.com/download/track/${encodeURIComponent(id)}/mp32/`;

    candidates.push({ url: directAudiodownload });

    if (isDirectJamendoMediaUrl(target.audioUrl) && target.audioUrl !== directAudiodownload) {
      candidates.push({ url: target.audioUrl });
    }
  }

  let mp3Buffer: ArrayBuffer | null = null;
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      mp3Buffer = await fetchMp3Buffer(candidate.url, candidate.credentials);
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!mp3Buffer) {
    throw new Error(
      lastError instanceof Error
        ? `Could not download MP3 (${lastError.message}).`
        : 'Could not download MP3 file.'
    );
  }

  const fileName = sanitizeMp3FileName(target.artistName, target.title, id);
  const mp3Blob = new Blob([mp3Buffer], { type: 'audio/mpeg' });
  const blobUrl = URL.createObjectURL(mp3Blob);

  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60_000);

  return fileName;
}
