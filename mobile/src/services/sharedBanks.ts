/**
 * Shared question-bank plaza client (Cloudflare Pages Function API).
 *
 * Viewing/importing is public. Uploading, updating and deleting require a
 * Firebase Auth ID token (`Authorization: Bearer <token>`) from a signed-in
 * Google account; ownership is tied to that account uid on the server.
 *
 * Admin moderation endpoints accept either a Firebase Auth ID token from an
 * authorized admin account (`Authorization: Bearer <token>`) or the fallback
 * `X-Admin-Key` header on Web (session only, never stored in synced state).
 */
import {
  ADMIN_ME_API_URL,
  ADMIN_SHARED_BANKS_API_URL,
  SHARED_BANKS_API_URL,
} from '@/config/content';
import type {
  SharedBankDraft,
  SharedBankPack,
  SharedBankSummary,
} from '@/lib/sharedBanks';

export type AdminBankStatus = 'active' | 'hidden';

export type AdminBankSummary = SharedBankSummary & {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  status: AdminBankStatus;
};

export type AdminBankPack = AdminBankSummary & { questions: SharedBankPack['questions'] };

export type AdminStats = {
  total: number;
  active: number;
  hidden: number;
  totalQuestions: number;
  owners: number;
};

export type AdminListResult = { banks: AdminBankSummary[]; stats: AdminStats };

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function readError(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (text) {
      const data: unknown = JSON.parse(text);
      if (isRecord(data) && typeof data.error === 'string' && data.error) return data.error;
    }
  } catch {
    // ignore malformed error body
  }
  return `共享題庫服務回應錯誤（HTTP ${res.status}）`;
}

async function request(url: string, init: RequestInit = {}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(init.headers || {}) },
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('連線逾時，請檢查網路後再試');
    }
    throw new Error('無法連線到共享題庫服務，請檢查網路後再試');
  }
  clearTimeout(timer);
  if (!res.ok) throw new Error(await readError(res));
  try {
    return await res.json();
  } catch {
    throw new Error('共享題庫服務回應格式不正確');
  }
}

function publicRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  return request(`${SHARED_BANKS_API_URL}${path}`, init);
}

export type AdminAuth = { idToken: string } | { adminKey: string };

function adminHeaders(auth: string | AdminAuth): Record<string, string> {
  if (typeof auth === 'string') return { 'X-Admin-Key': auth.trim() };
  if ('idToken' in auth) return bearer(auth.idToken);
  return { 'X-Admin-Key': auth.adminKey.trim() };
}

function adminRequest(path: string, auth: string | AdminAuth, init: RequestInit = {}): Promise<unknown> {
  return request(`${ADMIN_SHARED_BANKS_API_URL}${path}`, {
    ...init,
    headers: { ...(init.headers || {}), ...adminHeaders(auth) },
  });
}

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function normalizeSummary(raw: unknown): SharedBankSummary | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!/^[a-f0-9]{16,32}$/.test(id)) return null;
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    author: typeof raw.author === 'string' ? raw.author : '匿名同學',
    questionCount: typeof raw.questionCount === 'number' ? raw.questionCount : 0,
    subjectIds: Array.isArray(raw.subjectIds) ? raw.subjectIds.filter((s): s is string => typeof s === 'string') : [],
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
    mine: raw.mine === true,
  };
}

function normalizeAdminSummary(raw: unknown): AdminBankSummary | null {
  const base = normalizeSummary(raw);
  if (!base || !isRecord(raw)) return null;
  return {
    ...base,
    ownerUid: typeof raw.ownerUid === 'string' ? raw.ownerUid : '',
    ownerEmail: typeof raw.ownerEmail === 'string' ? raw.ownerEmail : '',
    ownerName: typeof raw.ownerName === 'string' ? raw.ownerName : '',
    status: raw.status === 'hidden' ? 'hidden' : 'active',
  };
}

export async function listSharedBanks(idToken?: string | null): Promise<SharedBankSummary[]> {
  const data = await publicRequest('', {
    method: 'GET',
    headers: idToken ? bearer(idToken) : {},
  });
  if (!isRecord(data) || !Array.isArray(data.banks)) throw new Error('共享題庫列表格式不正確');
  return data.banks.map(normalizeSummary).filter((b): b is SharedBankSummary => !!b);
}

export async function getSharedBank(id: string): Promise<SharedBankPack> {
  const data = await publicRequest(`/${encodeURIComponent(id)}`, { method: 'GET' });
  if (!isRecord(data)) throw new Error('共享題庫格式不正確');
  const summary = normalizeSummary(data.bank);
  const bank = isRecord(data.bank) ? data.bank : null;
  if (!summary || !bank || !Array.isArray(bank.questions)) throw new Error('共享題庫格式不正確');
  return { ...summary, questions: bank.questions as SharedBankPack['questions'] };
}

function requireToken(idToken: string | null | undefined): string {
  if (!idToken) throw new Error('請先登入 Google 帳號');
  return idToken;
}

export async function createSharedBank(
  draft: SharedBankDraft,
  idToken: string | null | undefined,
): Promise<SharedBankSummary> {
  const data = await publicRequest('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...bearer(requireToken(idToken)) },
    body: JSON.stringify(draft),
  });
  const bank = isRecord(data) ? normalizeSummary(data.bank) : null;
  if (!bank) throw new Error('共享題庫服務回應格式不正確');
  return bank;
}

export async function updateSharedBank(
  id: string,
  draft: SharedBankDraft,
  idToken: string | null | undefined,
): Promise<SharedBankSummary> {
  const data = await publicRequest(`/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...bearer(requireToken(idToken)) },
    body: JSON.stringify(draft),
  });
  const bank = isRecord(data) ? normalizeSummary(data.bank) : null;
  if (!bank) throw new Error('共享題庫服務回應格式不正確');
  return bank;
}

export async function deleteSharedBank(id: string, idToken: string | null | undefined): Promise<void> {
  await publicRequest(`/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: bearer(requireToken(idToken)),
  });
}

/* ------------------------------------------------------------------ */
/* Admin moderation API                                               */
/* ------------------------------------------------------------------ */

/**
 * Ask the server whether the signed-in Google account is an admin. Admin
 * emails live in Cloudflare KV (`admin:emails`), so the client never decides
 * from a hardcoded or bundled email list. Returns false on any error.
 */
export async function getAdminStatus(idToken: string | null | undefined): Promise<boolean> {
  if (!idToken) return false;
  try {
    const data = await request(ADMIN_ME_API_URL, {
      method: 'GET',
      headers: bearer(idToken),
    });
    return isRecord(data) && data.admin === true;
  } catch {
    return false;
  }
}

export async function adminListSharedBanks(auth: string | AdminAuth): Promise<AdminListResult> {
  const data = await adminRequest('', auth, { method: 'GET' });
  if (!isRecord(data) || !Array.isArray(data.banks) || !isRecord(data.stats)) {
    throw new Error('管理後台列表格式不正確');
  }
  const s = data.stats;
  const stats: AdminStats = {
    total: Number(s.total) || 0,
    active: Number(s.active) || 0,
    hidden: Number(s.hidden) || 0,
    totalQuestions: Number(s.totalQuestions) || 0,
    owners: Number(s.owners) || 0,
  };
  return {
    banks: data.banks.map(normalizeAdminSummary).filter((b): b is AdminBankSummary => !!b),
    stats,
  };
}

export async function adminGetSharedBank(id: string, auth: string | AdminAuth): Promise<AdminBankPack> {
  const data = await adminRequest(`/${encodeURIComponent(id)}`, auth, { method: 'GET' });
  if (!isRecord(data)) throw new Error('管理後台題庫格式不正確');
  const summary = normalizeAdminSummary(data.bank);
  const bank = isRecord(data.bank) ? data.bank : null;
  if (!summary || !bank || !Array.isArray(bank.questions)) throw new Error('管理後台題庫格式不正確');
  return { ...summary, questions: bank.questions as AdminBankPack['questions'] };
}

export async function adminSetSharedBankStatus(
  id: string,
  status: AdminBankStatus,
  auth: string | AdminAuth,
): Promise<AdminBankPack> {
  const data = await adminRequest(`/${encodeURIComponent(id)}`, auth, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!isRecord(data)) throw new Error('管理後台回應格式不正確');
  const summary = normalizeAdminSummary(data.bank);
  const bank = isRecord(data.bank) ? data.bank : null;
  if (!summary || !bank) throw new Error('管理後台回應格式不正確');
  return { ...summary, questions: (Array.isArray(bank.questions) ? bank.questions : []) as AdminBankPack['questions'] };
}

export async function adminDeleteSharedBank(id: string, auth: string | AdminAuth): Promise<void> {
  await adminRequest(`/${encodeURIComponent(id)}`, auth, { method: 'DELETE' });
}
