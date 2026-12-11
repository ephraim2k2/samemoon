export const MEMORY_SYMBOLS = ['🌙', '⭐', '💖', '🔥', '🌸', '🎵', '🦋', '🌈'];

export function getMemory(rec) {
  const m = rec?.memory;
  if (!m || typeof m !== 'object') return { round: 0, turns: [] };
  return {
    round: typeof m.round === 'number' && m.round >= 0 ? m.round : 0,
    turns: Array.isArray(m.turns) ? m.turns : [],
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getMemoryDeck(roomCode, round) {
  const deck = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS];
  let seed = hashSeed(`${roomCode || 'MOON'}:${round}`) || 1;
  for (let i = deck.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function memoryState(session) {
  const aRec = session.role === 'a' ? session.me : session.them;
  const bRec = session.role === 'a' ? session.them : session.me;
  const a = getMemory(aRec);
  const b = getMemory(bRec);

  const round = Math.max(a.round, b.round);
  const aTurns = a.round === round ? a.turns : [];
  const bTurns = b.round === round ? b.turns : [];
  const deck = getMemoryDeck(session.code, round);

  const matched = new Set();
  const matchedBy = {};
  let aScore = 0;
  let bScore = 0;
  let ia = 0;
  let ib = 0;
  let turnOwner = round % 2 === 0 ? 'a' : 'b';
  let lastMismatch = null;
  let totalTurns = 0;

  while (matched.size < 16) {
    const turns = turnOwner === 'a' ? aTurns : bTurns;
    const idx = turnOwner === 'a' ? ia : ib;
    if (idx >= turns.length) break;

    const code = turns[idx];
    if (turnOwner === 'a') ia += 1;
    else ib += 1;

    if (typeof code !== 'number' || code < 0 || code >= 256) break;
    const first = Math.floor(code / 16);
    const second = code % 16;
    if (first === second || matched.has(first) || matched.has(second)) break;

    totalTurns += 1;
    if (deck[first] === deck[second]) {
      matched.add(first);
      matched.add(second);
      matchedBy[first] = turnOwner;
      matchedBy[second] = turnOwner;
      if (turnOwner === 'a') aScore += 1;
      else bScore += 1;
    } else {
      lastMismatch = { first, second, by: turnOwner, seq: totalTurns };
      turnOwner = turnOwner === 'a' ? 'b' : 'a';
    }
  }

  const over = matched.size === 16;
  const myRole = session.role;
  const myTurn = !over && turnOwner === myRole;
  const myScore = myRole === 'a' ? aScore : bScore;
  const theirScore = myRole === 'a' ? bScore : aScore;

  let winner = null;
  if (over) {
    if (aScore > bScore) winner = 'a';
    else if (bScore > aScore) winner = 'b';
    else winner = 'draw';
  }

  return {
    round,
    deck,
    matched,
    matchedBy,
    myScore,
    theirScore,
    myTurn,
    over,
    winner,
    lastMismatch,
    totalTurns,
  };
}
