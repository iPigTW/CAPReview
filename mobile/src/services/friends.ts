/**
 * Friends + name card + study nudge API client (Cloudflare Pages Function).
 *
 * Every call requires a Firebase Auth ID token (`Authorization: Bearer ...`)
 * from a signed-in Google account; the server ties the card, friendships and
 * nudges to the verified Firebase uid. Notifications are in-app (the receiver
 * sees them on the Friends screen; no OS push notifications).
 */
import { FRIENDS_API_URL } from '@/config/content';
import {
  normalizeFriendCode,
  normalizeFriendCardInput,
  parseFriendCardResponse,
  parseFriendRequestResult,
  parseFriendsOverview,
  type FriendCard,
  type FriendCardInput,
  type FriendRequestResult,
  type FriendsOverview,
} from '@/lib/friends';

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
  return `好友服務回應錯誤（HTTP ${res.status}）`;
}

async function request(path: string, token: string, init: RequestInit = {}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(`${FRIENDS_API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('連線逾時，請檢查網路後再試');
    }
    throw new Error('無法連線到好友服務，請檢查網路後再試');
  }
  clearTimeout(timer);
  if (!res.ok) throw new Error(await readError(res));
  try {
    return await res.json();
  } catch {
    throw new Error('好友服務回應格式不正確');
  }
}

function requireToken(token: string | null | undefined): string {
  if (!token) throw new Error('登入狀態已失效，請重新登入 Google 帳號');
  return token;
}

export async function getFriendsOverview(idToken: string | null | undefined): Promise<FriendsOverview> {
  const data = await request('', requireToken(idToken), { method: 'GET' });
  return parseFriendsOverview(data);
}

export async function updateFriendCard(
  input: FriendCardInput,
  idToken: string | null | undefined,
): Promise<FriendCard> {
  const body = normalizeFriendCardInput(input);
  const data = await request('/card', requireToken(idToken), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  return parseFriendCardResponse(data);
}

export async function sendFriendRequest(
  code: string,
  idToken: string | null | undefined,
): Promise<FriendRequestResult> {
  const normalized = normalizeFriendCode(code);
  const data = await request('/requests', requireToken(idToken), {
    method: 'POST',
    body: JSON.stringify({ code: normalized }),
  });
  return parseFriendRequestResult(data);
}

export async function acceptFriendRequest(
  uid: string,
  idToken: string | null | undefined,
): Promise<void> {
  await request('/requests/accept', requireToken(idToken), {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export async function declineFriendRequest(
  uid: string,
  idToken: string | null | undefined,
): Promise<void> {
  await request('/requests/decline', requireToken(idToken), {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export async function removeFriend(uid: string, idToken: string | null | undefined): Promise<void> {
  await request(`/${encodeURIComponent(uid)}`, requireToken(idToken), { method: 'DELETE' });
}

export async function sendStudyNudge(
  toUid: string,
  message: string,
  idToken: string | null | undefined,
): Promise<void> {
  await request('/nudges', requireToken(idToken), {
    method: 'POST',
    body: JSON.stringify({ toUid, message: message.trim() }),
  });
}

export async function markNudgesRead(
  idToken: string | null | undefined,
  id?: string,
): Promise<{ updated: number }> {
  const data = await request('/nudges/read', requireToken(idToken), {
    method: 'POST',
    body: JSON.stringify(id ? { id } : {}),
  });
  return { updated: isRecord(data) && typeof data.updated === 'number' ? data.updated : 0 };
}
