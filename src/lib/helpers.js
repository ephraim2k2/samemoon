import { BANK } from '../data/questions';

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const clean = (c) => (c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const pretty = (c) => c.replace(/(.{5})(?=.)/g, '$1-');
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => ALPHA[b % ALPHA.length]).join('');
export const other = (r) => (r === 'a' ? 'b' : 'a');

export const store = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('samemoon') || 'null');
    } catch {
      return null;
    }
  },
  set(v) {
    try {
      if (v) localStorage.setItem('samemoon', JSON.stringify(v));
      else localStorage.removeItem('samemoon');
    } catch {
      // ignore storage errors
    }
  },
};

function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function shuffled(n, seed) {
  const r = seeded(seed);
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const orderCache = {};
export function order(code, bank, n) {
  const key = code + bank;
  return orderCache[key] || (orderCache[key] = shuffled(n, key));
}

export const isPick = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

export function answered(rec, game, q) {
  const a = rec && rec[game]?.[q];
  if (game === 'wave') return isPick(a, 2);
  return !!a && isPick(a.mine, 4) && isPick(a.guess, 4);
}

export function waitingForMe(session, game) {
  if (!session?.them) return 0;
  return BANK[game].filter((_, q) => answered(session.them, game, q) && !answered(session.me, game, q)).length;
}

export const SCHEMA_VERSION = 1;

export function blank(name) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return {
    v: SCHEMA_VERSION,
    name,
    tz,
    rev: 0,
    guess: {},
    wave: {},
    lies: { sets: [], guesses: {} },
    dare: [],
    nudge: 0,
    heartsTotal: 0,
    streakDays: 1,
    lastActiveDate: todayKey(tz),
    notes: [],
    favorites: [],
  };
}

export function migrateRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const rawLies = r.lies && typeof r.lies === 'object' ? r.lies : {};
  const tz = r.tz || 'UTC';
  return {
    v: typeof r.v === 'number' ? r.v : SCHEMA_VERSION,
    uid: r.uid || '',
    name: r.name,
    tz,
    rev: r.rev,
    guess: r.guess || {},
    wave: r.wave || {},
    lies: {
      sets: Array.isArray(rawLies.sets) ? rawLies.sets : [],
      guesses: rawLies.guesses && typeof rawLies.guesses === 'object' ? rawLies.guesses : {},
    },
    dare: Array.isArray(r.dare) ? r.dare : [],
    nudge: typeof r.nudge === 'number' ? r.nudge : 0,
    heartsTotal: typeof r.heartsTotal === 'number' ? r.heartsTotal : 0,
    streakDays: typeof r.streakDays === 'number' ? r.streakDays : 0,
    notes: Array.isArray(r.notes) ? r.notes : [],
    favorites: Array.isArray(r.favorites) ? r.favorites : [],
    ...(typeof r.lastActiveDate === 'string' && r.lastActiveDate.length > 0
      ? { lastActiveDate: r.lastActiveDate }
      : {}),
    ...(typeof r.nextMeetDate === 'string' && r.nextMeetDate.length > 0
      ? { nextMeetDate: r.nextMeetDate }
      : {}),
    ...(typeof r.nextMeetAt === 'number' ? { nextMeetAt: r.nextMeetAt } : {}),
    ...(r.pingNote && typeof r.pingNote === 'object' ? { pingNote: r.pingNote } : {}),
    ...(typeof r.lastSeenAt === 'number' ? { lastSeenAt: r.lastSeenAt } : {}),
    ...(typeof r.chatSeenAt === 'number' ? { chatSeenAt: r.chatSeenAt } : {}),
    ...(r.ttt && typeof r.ttt === 'object' ? { ttt: r.ttt } : {}),
    ...(r.memory && typeof r.memory === 'object' ? { memory: r.memory } : {}),
    ...(r.whot && typeof r.whot === 'object' ? { whot: r.whot } : {}),
    ...(typeof r.photoUrl === 'string' && r.photoUrl.length > 0 ? { photoUrl: r.photoUrl } : {}),
  };
}

export function formatLastSeen(ts, now = Date.now()) {
  if (!ts) return 'away';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 45) return 'here now';
  if (diffSec < 3600) return `last seen ${Math.max(1, Math.floor(diffSec / 60))}m ago`;
  if (diffSec < 86400) return `last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `last seen ${Math.floor(diffSec / 86400)}d ago`;
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

export function todayKey(tz) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function bumpStreak(me) {
  const today = todayKey(me.tz);
  if (me.lastActiveDate === today) return me;
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const nextStreak = me.lastActiveDate === yesterday ? (me.streakDays || 0) + 1 : 1;
  return {
    ...me,
    streakDays: nextStreak,
    lastActiveDate: today,
  };
}

export function createSession(code, role, me, them) {
  return {
    code,
    role,
    me,
    them: them || null,
    at: { guess: 0, wave: 0 },
    seenNudge: 0,
  };
}

export function validRecord(r) {
  return (
    !!r &&
    typeof r.name === 'string' &&
    typeof r.rev === 'number' &&
    typeof r.guess === 'object' &&
    r.guess !== null &&
    typeof r.wave === 'object' &&
    r.wave !== null &&
    Array.isArray(r.dare) &&
    typeof r.nudge === 'number'
  );
}

export function formatPlaceTime(rec, now = new Date()) {
  let time = '--:--';
  let city = '';
  if (rec) {
    try {
      time = new Intl.DateTimeFormat([], {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: rec.tz,
      }).format(now);
      city = rec.tz.split('/').pop().replace(/_/g, ' ');
    } catch {
      // ignore invalid timezone
    }
  }
  return { time, city };
}

export function deduplicateRooms(list, activeCode = '') {
  if (!Array.isArray(list) || list.length <= 1) return list || [];
  const ordered = [...list].sort((a, b) => {
    if (a.roomCode === activeCode) return -1;
    if (b.roomCode === activeCode) return 1;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
  const seenUids = new Set();
  const seenNames = new Set();
  const seenCodes = new Set();
  const out = [];
  for (const entry of ordered) {
    if (!entry?.roomCode || seenCodes.has(entry.roomCode)) continue;
    const uidKey = entry.partnerUid ? String(entry.partnerUid) : '';
    const nameKey = entry.partnerName ? entry.partnerName.trim().toLowerCase() : '';
    if (uidKey && seenUids.has(uidKey)) continue;
    if (nameKey && nameKey !== 'waiting for partner' && seenNames.has(nameKey)) continue;
    seenCodes.add(entry.roomCode);
    if (uidKey) seenUids.add(uidKey);
    if (nameKey && nameKey !== 'waiting for partner') seenNames.add(nameKey);
    out.push(entry);
  }
  return out;
}
