/**
 * Friends + custom name card + study nudge helpers (pure logic and API shapes).
 *
 * Backend storage and auth live in Cloudflare Pages Functions
 * (`functions/api/friends/[[path]].js`); these helpers keep validation,
 * API-response normalisation and card theming identical across web/native.
 */

export const FRIEND_EMOJIS = ['📚', '✨', '🔥', '🌱', '🧠', '🎯', '🌙', '☕', '🐣', '🦊', '🐼', '🚀'] as const;
export const FRIEND_THEMES = ['teal', 'gold', 'sunset', 'sky', 'plum'] as const;
export type FriendEmoji = (typeof FRIEND_EMOJIS)[number];
export type FriendThemeId = (typeof FRIEND_THEMES)[number];

export const NUDGE_PRESETS = [
  '一起去讀書吧！',
  '現在開始讀 30 分鐘？',
  '會考加油，一起衝！',
  '休息夠了，來讀一點吧！',
] as const;

export const FRIEND_LIMITS = {
  displayName: 20,
  motto: 40,
  nudgeMessage: 60,
  codeLength: 8,
} as const;

export type FriendCard = {
  uid: string;
  /** Display form `XXXX-XXXX`. */
  code: string;
  displayName: string;
  motto: string;
  emoji: FriendEmoji;
  theme: FriendThemeId;
  createdAt: number;
  updatedAt: number;
};

export type FriendRequestItem = {
  card: FriendCard;
  requestedAt: number;
};

export type StudyNudge = {
  id: string;
  fromUid: string;
  fromName: string;
  fromEmoji: FriendEmoji;
  fromTheme: FriendThemeId;
  message: string;
  createdAt: number;
  read: boolean;
};

export type FriendsOverview = {
  card: FriendCard;
  friends: FriendCard[];
  incoming: FriendRequestItem[];
  outgoing: FriendRequestItem[];
  nudges: StudyNudge[];
  unread: number;
};

export type FriendCardInput = {
  displayName: string;
  motto: string;
  emoji: FriendEmoji;
  theme: FriendThemeId;
};

export type FriendRequestResult = {
  status: 'pending' | 'accepted';
  card: FriendCard | null;
};

export type CardPalette = {
  colors: [string, string];
  ink: string;
  sub: string;
  chipBg: string;
  chipInk: string;
  border: string;
};

export const FRIEND_THEME_META: Record<
  FriendThemeId,
  { label: string; light: CardPalette; dark: CardPalette }
> = {
  teal: {
    label: '墨綠',
    light: {
      colors: ['#FFF8EA', '#FBEBCB'],
      ink: '#1D2A28',
      sub: '#7A5A14',
      chipBg: 'rgba(255,255,255,0.65)',
      chipInk: '#164E4A',
      border: 'rgba(22,78,74,0.12)',
    },
    dark: {
      colors: ['#1B2D2B', '#223A37'],
      ink: '#ECF3F0',
      sub: '#E9C15A',
      chipBg: 'rgba(255,255,255,0.10)',
      chipInk: '#BFE3DD',
      border: 'rgba(255,255,255,0.10)',
    },
  },
  gold: {
    label: '暖金',
    light: {
      colors: ['#FFF4CC', '#FCE29A'],
      ink: '#3F2C06',
      sub: '#7B5A12',
      chipBg: 'rgba(255,255,255,0.55)',
      chipInk: '#6B4A08',
      border: 'rgba(138,94,11,0.16)',
    },
    dark: {
      colors: ['#3B3018', '#4B3C1D'],
      ink: '#FFF4D6',
      sub: '#F2C14E',
      chipBg: 'rgba(255,255,255,0.10)',
      chipInk: '#FFE3A3',
      border: 'rgba(255,255,255,0.10)',
    },
  },
  sunset: {
    label: '夕陽',
    light: {
      colors: ['#FFE6D6', '#FFD0B5'],
      ink: '#4B2616',
      sub: '#9A4A25',
      chipBg: 'rgba(255,255,255,0.55)',
      chipInk: '#8A3C19',
      border: 'rgba(154,74,37,0.16)',
    },
    dark: {
      colors: ['#3D2519', '#4A2B1C'],
      ink: '#FFEADF',
      sub: '#FFB38F',
      chipBg: 'rgba(255,255,255,0.10)',
      chipInk: '#FFD0BC',
      border: 'rgba(255,255,255,0.10)',
    },
  },
  sky: {
    label: '晴空',
    light: {
      colors: ['#E1F0FF', '#C9E4FC'],
      ink: '#12324B',
      sub: '#356B96',
      chipBg: 'rgba(255,255,255,0.55)',
      chipInk: '#1F4F73',
      border: 'rgba(53,107,150,0.16)',
    },
    dark: {
      colors: ['#162C3C', '#1D3B50'],
      ink: '#EAF6FF',
      sub: '#9DCBEF',
      chipBg: 'rgba(255,255,255,0.10)',
      chipInk: '#CBE4F7',
      border: 'rgba(255,255,255,0.10)',
    },
  },
  plum: {
    label: '紫櫻',
    light: {
      colors: ['#F4E5FF', '#E8D2FB'],
      ink: '#35204A',
      sub: '#72509A',
      chipBg: 'rgba(255,255,255,0.55)',
      chipInk: '#553478',
      border: 'rgba(114,80,154,0.16)',
    },
    dark: {
      colors: ['#2B1E3B', '#39274D'],
      ink: '#F6ECFF',
      sub: '#D2B5F0',
      chipBg: 'rgba(255,255,255,0.10)',
      chipInk: '#E4D2F7',
      border: 'rgba(255,255,255,0.10)',
    },
  },
};

export function isFriendEmoji(value: unknown): value is FriendEmoji {
  return typeof value === 'string' && (FRIEND_EMOJIS as readonly string[]).includes(value);
}

export function isFriendTheme(value: unknown): value is FriendThemeId {
  return typeof value === 'string' && (FRIEND_THEMES as readonly string[]).includes(value);
}

export function cardTheme(theme: unknown, dark: boolean): { id: FriendThemeId; label: string } & CardPalette {
  const id: FriendThemeId = isFriendTheme(theme) ? theme : 'teal';
  const meta = FRIEND_THEME_META[id];
  return { id, label: meta.label, ...(dark ? meta.dark : meta.light) };
}

/* ------------------------------------------------------------------ */
/* Friend code formatting                                              */
/* ------------------------------------------------------------------ */

/** Raw uppercase letters/digits (dashes/spaces removed). */
export function normalizeFriendCode(value: string): string {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Display form `XXXX-XXXX`; returns cleaned text when it is not 8 characters yet. */
export function formatFriendCode(value: string): string {
  const raw = normalizeFriendCode(value);
  return raw.length === FRIEND_LIMITS.codeLength ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}

/** Live text-input formatter: uppercase, at most 8 characters, auto dash after 4. */
export function formatFriendCodeInput(value: string): string {
  const raw = normalizeFriendCode(value).slice(0, FRIEND_LIMITS.codeLength);
  return raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}

export function isValidFriendCode(value: string): boolean {
  const raw = normalizeFriendCode(value);
  return raw.length === FRIEND_LIMITS.codeLength && /^[A-Z0-9]+$/.test(raw);
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export function validateFriendCardInput(input: FriendCardInput): string | null {
  const name = input.displayName.trim();
  if (!name) return '請填寫名片暱稱';
  if (name.length > FRIEND_LIMITS.displayName) return `名片暱稱最多 ${FRIEND_LIMITS.displayName} 字`;
  if (input.motto.trim().length > FRIEND_LIMITS.motto) return `名片狀態最多 ${FRIEND_LIMITS.motto} 字`;
  if (!isFriendEmoji(input.emoji)) return '請選擇名片頭像';
  if (!isFriendTheme(input.theme)) return '請選擇名片主題';
  return null;
}

export function normalizeFriendCardInput(input: FriendCardInput): FriendCardInput {
  return {
    displayName: input.displayName.trim().slice(0, FRIEND_LIMITS.displayName),
    motto: input.motto.trim().slice(0, FRIEND_LIMITS.motto),
    emoji: isFriendEmoji(input.emoji) ? input.emoji : FRIEND_EMOJIS[0],
    theme: isFriendTheme(input.theme) ? input.theme : 'teal',
  };
}

export function validateNudgeMessage(message: string): string | null {
  const text = message.trim();
  if (!text) return '請輸入提醒內容';
  if (text.length > FRIEND_LIMITS.nudgeMessage) return `提醒內容最多 ${FRIEND_LIMITS.nudgeMessage} 字`;
  return null;
}

export function normalizeNudgeMessage(message: string): string {
  return message.trim().slice(0, FRIEND_LIMITS.nudgeMessage);
}

/** Badge on the "我的" menu: unread nudges + incoming friend requests. */
export function friendsBadgeCount(overview: Pick<FriendsOverview, 'unread' | 'incoming'>): number {
  return Math.max(0, Math.floor(overview.unread)) + overview.incoming.length;
}

/* ------------------------------------------------------------------ */
/* Background notification helpers                                     */
/* ------------------------------------------------------------------ */

export const MAX_NOTIFICATIONS_PER_CHECK = 3;
export const MAX_NOTIFIED_IDS_KEPT = 80;

/**
 * Pick unread nudges that have not already produced a system notification.
 * Preserves the server order (newest first) and caps each check to avoid a
 * burst of notifications.
 */
export function selectNewUnreadNudges<T extends Pick<StudyNudge, 'id' | 'read'>>(
  nudges: T[],
  seenIds: Iterable<string>,
  limit: number = MAX_NOTIFICATIONS_PER_CHECK,
): T[] {
  const seen = new Set(seenIds);
  const out: T[] = [];
  const max = Math.max(0, Math.floor(limit));
  if (max === 0) return out;
  for (const nudge of nudges) {
    if (nudge.read || seen.has(nudge.id)) continue;
    out.push(nudge);
    if (out.length >= max) break;
  }
  return out;
}

/** Newest notified IDs first, de-duplicated and bounded for AsyncStorage. */
export function mergeNotifiedIds(
  seenIds: string[],
  freshIds: string[],
  limit: number = MAX_NOTIFIED_IDS_KEPT,
): string[] {
  const out: string[] = [];
  const max = Math.max(0, Math.floor(limit));
  const add = (id: string) => {
    if (id && out.length < max && !out.includes(id)) out.push(id);
  };
  for (const id of freshIds) add(id);
  for (const id of seenIds) add(id);
  return out;
}

export function timeAgo(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - ts);
  if (diff < 60_000) return '剛剛';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分鐘前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小時前`;
  const days = Math.floor(diff / 86_400_000);
  if (days < 7) return `${days} 天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/* ------------------------------------------------------------------ */
/* API response normalisation                                          */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function toNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function normalizeFriendCard(raw: unknown): FriendCard | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.uid !== 'string' || !raw.uid) return null;
  const code = formatFriendCode(typeof raw.code === 'string' ? raw.code : '');
  if (!isValidFriendCode(code)) return null;
  const displayName = typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName.trim() : '同學';
  const motto = typeof raw.motto === 'string' ? raw.motto : '';
  return {
    uid: raw.uid,
    code,
    displayName: displayName.slice(0, FRIEND_LIMITS.displayName),
    motto: motto.slice(0, FRIEND_LIMITS.motto),
    emoji: isFriendEmoji(raw.emoji) ? raw.emoji : FRIEND_EMOJIS[0],
    theme: isFriendTheme(raw.theme) ? raw.theme : 'teal',
    createdAt: toNumber(raw.createdAt),
    updatedAt: toNumber(raw.updatedAt),
  };
}

export function normalizeFriendRequestItem(raw: unknown): FriendRequestItem | null {
  if (!isRecord(raw)) return null;
  const card = normalizeFriendCard(raw.card);
  if (!card) return null;
  return { card, requestedAt: toNumber(raw.requestedAt) };
}

export function normalizeStudyNudge(raw: unknown): StudyNudge | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  if (typeof raw.fromUid !== 'string' || !raw.fromUid) return null;
  if (typeof raw.message !== 'string') return null;
  return {
    id: raw.id,
    fromUid: raw.fromUid,
    fromName: typeof raw.fromName === 'string' && raw.fromName.trim() ? raw.fromName.trim() : '好友',
    fromEmoji: isFriendEmoji(raw.fromEmoji) ? raw.fromEmoji : FRIEND_EMOJIS[0],
    fromTheme: isFriendTheme(raw.fromTheme) ? raw.fromTheme : 'teal',
    message: raw.message,
    createdAt: toNumber(raw.createdAt),
    read: raw.read === true,
  };
}

export function parseFriendsOverview(raw: unknown): FriendsOverview {
  if (!isRecord(raw)) throw new Error('好友服務回應格式不正確');
  const card = normalizeFriendCard(raw.card);
  if (!card) throw new Error('好友服務回應格式不正確');
  const list = <T>(value: unknown, parse: (item: unknown) => T | null): T[] =>
    Array.isArray(value) ? value.map(parse).filter((v): v is T => v !== null) : [];
  const nudges = list(raw.nudges, normalizeStudyNudge);
  return {
    card,
    friends: list(raw.friends, normalizeFriendCard),
    incoming: list(raw.incoming, normalizeFriendRequestItem),
    outgoing: list(raw.outgoing, normalizeFriendRequestItem),
    nudges,
    unread: typeof raw.unread === 'number' ? Math.max(0, Math.floor(raw.unread)) : nudges.filter((n) => !n.read).length,
  };
}

export function parseFriendCardResponse(raw: unknown): FriendCard {
  const card = isRecord(raw) ? normalizeFriendCard(raw.card) : null;
  if (!card) throw new Error('名片回應格式不正確');
  return card;
}

export function parseFriendRequestResult(raw: unknown): FriendRequestResult {
  if (!isRecord(raw) || (raw.status !== 'pending' && raw.status !== 'accepted')) {
    throw new Error('好友邀請回應格式不正確');
  }
  return { status: raw.status, card: normalizeFriendCard(raw.card) };
}
