export const WHOT_SHAPES = [
  { id: 'circle', label: 'Circle', symbol: '●' },
  { id: 'triangle', label: 'Triangle', symbol: '▲' },
  { id: 'cross', label: 'Cross', symbol: '✚' },
  { id: 'square', label: 'Square', symbol: '■' },
  { id: 'star', label: 'Star', symbol: '★' },
];

const SHAPE_NUMS = {
  circle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  triangle: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  cross: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  square: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  star: [1, 2, 3, 4, 5, 7, 8],
};

const VALID_WISHES = new Set(['circle', 'triangle', 'cross', 'square', 'star']);

export function getWhot(rec) {
  const w = rec?.whot;
  if (!w || typeof w !== 'object') return { round: 0, moves: [], wins: 0 };
  return {
    round: typeof w.round === 'number' && w.round >= 0 ? w.round : 0,
    moves: Array.isArray(w.moves) ? w.moves : [],
    wins: typeof w.wins === 'number' && w.wins >= 0 ? w.wins : 0,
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

function shuffleWithSeed(items, seedStr) {
  const arr = [...items];
  let seed = hashSeed(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function buildWhotDeck(roomCode, round) {
  const cards = [];
  let id = 0;
  for (const [shape, nums] of Object.entries(SHAPE_NUMS)) {
    for (const num of nums) {
      cards.push({ id: id++, shape, num });
    }
  }
  for (let i = 0; i < 5; i += 1) {
    cards.push({ id: id++, shape: 'whot', num: 20 });
  }
  return shuffleWithSeed(cards, `${roomCode || 'MOON'}:whot:${round}`);
}

export function canPlayWhotCard(card, topCard, activeShape) {
  if (!card || !topCard) return false;
  if (card.num === 20) return true;
  return card.shape === activeShape || card.num === topCard.num;
}

export function getShapeMeta(shapeId) {
  return WHOT_SHAPES.find((s) => s.id === shapeId) || { id: 'whot', label: 'Whot', symbol: 'W' };
}

export function actionLabel(num) {
  switch (num) {
    case 1:
      return 'Hold On';
    case 2:
      return 'Pick Two';
    case 5:
      return 'Pick Three';
    case 8:
      return 'Suspension';
    case 14:
      return 'General Market';
    case 20:
      return 'Whot!';
    default:
      return '';
  }
}

export function whotState(session) {
  const aRec = session.role === 'a' ? session.me : session.them;
  const bRec = session.role === 'a' ? session.them : session.me;
  const a = getWhot(aRec);
  const b = getWhot(bRec);

  const round = Math.max(a.round, b.round);
  const aMoves = a.round === round ? a.moves : [];
  const bMoves = b.round === round ? b.moves : [];
  const deck = buildWhotDeck(session.code, round);

  const hands = {
    a: deck.slice(0, 6),
    b: deck.slice(6, 12),
  };

  let starterIdx = 12;
  while (starterIdx < deck.length - 1 && deck[starterIdx].num === 20) {
    starterIdx += 1;
  }
  const starterCard = deck[starterIdx];
  const market = deck.filter((_, idx) => idx >= 12 && idx !== starterIdx);
  const discard = [starterCard];

  let activeShape = starterCard.shape;
  let ia = 0;
  let ib = 0;
  let turnOwner = round % 2 === 0 ? 'a' : 'b';
  let winnerRole = null;
  let reshuffleSeq = 0;
  let lastAction = null;

  const drawFromMarket = (targetRole, count) => {
    let drawn = 0;
    for (let k = 0; k < count; k += 1) {
      if (market.length === 0) {
        if (discard.length <= 1) break;
        const top = discard.pop();
        reshuffleSeq += 1;
        const recycled = shuffleWithSeed(discard.splice(0, discard.length), `${session.code}:r:${round}:${reshuffleSeq}`);
        market.push(...recycled);
        discard.push(top);
      }
      const nextCard = market.shift();
      if (!nextCard) break;
      hands[targetRole].push(nextCard);
      drawn += 1;
    }
    return drawn;
  };

  while (!winnerRole) {
    const moves = turnOwner === 'a' ? aMoves : bMoves;
    const idx = turnOwner === 'a' ? ia : ib;
    if (idx >= moves.length) break;

    const raw = moves[idx];
    if (turnOwner === 'a') ia += 1;
    else ib += 1;

    if (typeof raw !== 'string') break;
    const otherRole = turnOwner === 'a' ? 'b' : 'a';

    if (raw === 'd') {
      const drawn = drawFromMarket(turnOwner, 1);
      lastAction = {
        by: turnOwner,
        type: 'draw',
        count: drawn,
      };
      turnOwner = otherRole;
      continue;
    }

    if (!raw.startsWith('p:')) break;
    const parts = raw.split(':');
    const handIdx = Number(parts[1]);
    if (!Number.isInteger(handIdx) || handIdx < 0 || handIdx >= hands[turnOwner].length) break;

    const card = hands[turnOwner][handIdx];
    const topCard = discard[discard.length - 1];
    if (!canPlayWhotCard(card, topCard, activeShape)) break;

    hands[turnOwner].splice(handIdx, 1);
    discard.push(card);

    if (card.num === 20) {
      const wish = VALID_WISHES.has(parts[2]) ? parts[2] : 'circle';
      activeShape = wish;
      lastAction = { by: turnOwner, type: 'play', card, wish };
      if (hands[turnOwner].length === 0) {
        winnerRole = turnOwner;
        break;
      }
      turnOwner = otherRole;
      continue;
    }

    activeShape = card.shape;
    if (hands[turnOwner].length === 0) {
      lastAction = { by: turnOwner, type: 'play', card };
      winnerRole = turnOwner;
      break;
    }

    if (card.num === 1 || card.num === 8) {
      lastAction = { by: turnOwner, type: 'play', card };
      // Hold On (1) or Suspension (8): current player plays again
    } else if (card.num === 2) {
      const drawn = drawFromMarket(otherRole, 2);
      lastAction = { by: turnOwner, type: 'play', card, penalty: drawn };
    } else if (card.num === 5) {
      const drawn = drawFromMarket(otherRole, 3);
      lastAction = { by: turnOwner, type: 'play', card, penalty: drawn };
    } else if (card.num === 14) {
      const drawn = drawFromMarket(otherRole, 1);
      lastAction = { by: turnOwner, type: 'play', card, penalty: drawn };
    } else {
      lastAction = { by: turnOwner, type: 'play', card };
      turnOwner = otherRole;
    }
  }

  const myRole = session.role;
  const theirRole = myRole === 'a' ? 'b' : 'a';
  const myHand = hands[myRole];
  const theirCount = hands[theirRole].length;
  const topCard = discard[discard.length - 1];
  const over = Boolean(winnerRole);
  const myTurn = !over && turnOwner === myRole;

  return {
    round,
    myHand,
    theirCount,
    topCard,
    activeShape,
    marketCount: market.length,
    discardCount: discard.length,
    turnOwner,
    myTurn,
    over,
    winnerRole,
    myWins: myRole === 'a' ? a.wins : b.wins,
    theirWins: myRole === 'a' ? b.wins : a.wins,
    lastAction,
  };
}
