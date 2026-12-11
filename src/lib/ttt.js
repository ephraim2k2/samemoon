// Tic-tac-toe (X & O) state derived from both partners' records.
// Each player only writes their own moves, so the two phones never overwrite each other.
// Seat "a" plays X, seat "b" plays O. The starting player alternates every round.

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function getTtt(rec) {
  const t = rec?.ttt;
  return {
    round: Number.isInteger(t?.round) && t.round >= 0 ? t.round : 0,
    moves: Array.isArray(t?.moves)
      ? t.moves.filter((n) => Number.isInteger(n) && n >= 0 && n < 9)
      : [],
    wins: typeof t?.wins === 'number' && t.wins >= 0 ? t.wins : 0,
  };
}

export function findWin(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return null;
}

export function tttState(session) {
  const me = getTtt(session?.me);
  const them = getTtt(session?.them);
  const round = Math.max(me.round, them.round);
  const myMoves = me.round === round ? me.moves : [];
  const theirMoves = them.round === round ? them.moves : [];

  const mySymbol = session?.role === 'a' ? 'X' : 'O';
  const theirSymbol = mySymbol === 'X' ? 'O' : 'X';

  const board = Array(9).fill(null);
  myMoves.forEach((i) => { board[i] = mySymbol; });
  theirMoves.forEach((i) => { if (!board[i]) board[i] = theirSymbol; });

  const starterRole = round % 2 === 0 ? 'a' : 'b';
  const iStart = starterRole === session?.role;
  const isMyTurnByCount = iStart
    ? myMoves.length === theirMoves.length
    : theirMoves.length > myMoves.length;

  const win = findWin(board);
  const full = board.every(Boolean);
  const over = Boolean(win) || full;

  return {
    round,
    board,
    mySymbol,
    theirSymbol,
    myMoves,
    iStart,
    myTurn: !over && isMyTurnByCount,
    over,
    winner: win ? win.winner : null,
    line: win ? win.line : null,
    draw: !win && full,
    myWins: me.wins,
    theirWins: them.wins,
  };
}
