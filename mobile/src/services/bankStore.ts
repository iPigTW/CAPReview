/**
 * Web/default bank store: keeps downloaded JSON in memory for the current
 * page session; the browser HTTP cache (plus Cloudflare CDN) handles repeat
 * visits and the content-hashed file names make those responses immutable.
 */
export { downloadText } from './bankDownload';

const memory = new Map<string, string>();

export async function readCachedBankText(name: string): Promise<string | null> {
  const value = memory.get(name);
  return value ? value : null;
}

export async function writeCachedBankText(name: string, text: string): Promise<void> {
  memory.set(name, text);
}
