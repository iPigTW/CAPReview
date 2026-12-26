/**
 * Cloud question-bank loader.
 *
 * First launch: fetch manifest -> download curriculum + exams JSON -> persist
 * them locally. Later launches: load the cached JSON synchronously (fast,
 * offline) and optionally refresh the cache in the background for the next
 * launch when the manifest version changed. Images are loaded on demand from
 * the CDN by URL (see examImageUrl) and cached by the platform image loader.
 */
import { BANK_BASE_URL, bankFileUrl, type CloudBankManifest } from '@/config/content';
import { downloadText, readCachedBankText, writeCachedBankText } from './bankStore';

const MANIFEST_CACHE = 'manifest.json';
const CURRICULUM_CACHE = 'curriculum.json';
const EXAMS_CACHE = 'exams.json';

export type CloudBankPayload = {
  manifest: CloudBankManifest;
  curriculum: unknown;
  exams: unknown;
  fromCache: boolean;
};

export type BankProgress = (message: string) => void;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parseBankManifest(text: string): CloudBankManifest {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw) || raw.v !== 1 || typeof raw.version !== 'string') {
    throw new Error('題庫資訊格式不正確');
  }
  const curriculum = raw.curriculum;
  const exams = raw.exams;
  if (
    !isRecord(curriculum) ||
    typeof curriculum.path !== 'string' ||
    !isRecord(exams) ||
    typeof exams.path !== 'string'
  ) {
    throw new Error('題庫資訊缺少檔案路徑');
  }
  return raw as unknown as CloudBankManifest;
}

function parseCurriculum(text: string): unknown {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || data.length < 1) throw new Error('複習題庫格式不正確');
  return data;
}

function parseExams(text: string): unknown {
  const data: unknown = JSON.parse(text);
  if (!isRecord(data) || !Array.isArray(data.questions) || !isRecord(data.subjects)) {
    throw new Error('歷屆題庫格式不正確');
  }
  return data;
}

async function readCachedBank(): Promise<CloudBankPayload | null> {
  const [manifestText, curriculumText, examsText] = await Promise.all([
    readCachedBankText(MANIFEST_CACHE),
    readCachedBankText(CURRICULUM_CACHE),
    readCachedBankText(EXAMS_CACHE),
  ]);
  if (!manifestText || !curriculumText || !examsText) return null;
  try {
    return {
      manifest: parseBankManifest(manifestText),
      curriculum: parseCurriculum(curriculumText),
      exams: parseExams(examsText),
      fromCache: true,
    };
  } catch {
    return null;
  }
}

async function fetchManifest(): Promise<CloudBankManifest> {
  const text = await downloadText(`${BANK_BASE_URL}/manifest.json?t=${Date.now()}`, 10000);
  return parseBankManifest(text);
}

async function downloadBank(manifest: CloudBankManifest, onProgress?: BankProgress): Promise<CloudBankPayload> {
  onProgress?.('正在下載複習題庫（1 / 2）…');
  const curriculumText = await downloadText(bankFileUrl(manifest.curriculum.path), 45000);
  const curriculum = parseCurriculum(curriculumText);
  onProgress?.('正在下載歷屆題庫與原卷資料（2 / 2）…');
  const examsText = await downloadText(bankFileUrl(manifest.exams.path), 45000);
  const exams = parseExams(examsText);
  // Persist only after both payloads parsed successfully.
  await Promise.all([
    writeCachedBankText(CURRICULUM_CACHE, curriculumText),
    writeCachedBankText(EXAMS_CACHE, examsText),
    writeCachedBankText(MANIFEST_CACHE, JSON.stringify(manifest)),
  ]);
  return { manifest, curriculum, exams, fromCache: false };
}

/** Load the bank: local cache first, otherwise download from the cloud. */
export async function loadCloudBank(onProgress?: BankProgress): Promise<CloudBankPayload> {
  const cached = await readCachedBank();
  if (cached) return cached;
  onProgress?.('正在連線取得題庫資訊…');
  const manifest = await fetchManifest();
  return downloadBank(manifest, onProgress);
}

/**
 * Background cache refresh for the next launch. Returns true when a newer
 * bank version was downloaded and saved (the running session keeps its data).
 */
export async function refreshCloudBankCache(currentVersion: string, onProgress?: BankProgress): Promise<boolean> {
  try {
    const manifest = await fetchManifest();
    if (manifest.version === currentVersion) return false;
    await downloadBank(manifest, onProgress);
    return true;
  } catch {
    return false;
  }
}

/** Test/debug helper to drop the web in-memory copy. */
export async function clearCachedBankForTests(): Promise<void> {
  for (const name of [MANIFEST_CACHE, CURRICULUM_CACHE, EXAMS_CACHE]) {
    await writeCachedBankText(name, '');
  }
}
