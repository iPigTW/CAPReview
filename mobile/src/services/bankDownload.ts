/** Shared network download helper for the cloud bank (web + native). */
export async function downloadText(url: string, timeoutMs = 30000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('連線逾時，請檢查網路後重試');
    }
    if (err instanceof Error && /^HTTP \d+/.test(err.message)) {
      throw new Error(`題庫伺服器暫時無法使用（${err.message}）`);
    }
    throw new Error('無法連線至題庫伺服器，請檢查網路後重試');
  } finally {
    clearTimeout(timer);
  }
}
