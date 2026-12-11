import { useEffect, useRef } from 'react';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { findWin, getTtt, tttState } from '../lib/ttt';

export default function TicTacToe() {
  const { session, commit } = useSession();
  const { showToast, spawnConfetti } = useFeedback();

  const st = tttState(session);
  const theirName = session.them ? session.them.name : 'your partner';
  const winLine = new Set(st.line || []);
  const prevWinKeyRef = useRef(`${st.round}:${st.winner || ''}`);

  useEffect(() => {
    const key = `${st.round}:${st.winner || ''}`;
    if (st.winner && prevWinKeyRef.current !== key) {
      spawnConfetti();
    }
    prevWinKeyRef.current = key;
  }, [st.round, st.winner, spawnConfetti]);

  const handleMove = (i) => {
    if (!session.them || !st.myTurn || st.board[i]) return;
    const nextBoard = [...st.board];
    nextBoard[i] = st.mySymbol;
    const won = findWin(nextBoard)?.winner === st.mySymbol;

    commit((cur) => {
      const t = getTtt(cur.me);
      const moves = t.round === st.round ? t.moves : [];
      if (moves.includes(i)) return cur;
      return {
        ...cur,
        me: {
          ...cur.me,
          ttt: { round: st.round, moves: [...moves, i], wins: t.wins + (won ? 1 : 0) },
        },
      };
    });

    if (won) {
      showToast('You win this round! 🎉');
    }
  };

  const handlePlayAgain = () => {
    if (!st.over) return;
    commit((cur) => {
      const t = getTtt(cur.me);
      if (t.round > st.round) return cur;
      return { ...cur, me: { ...cur.me, ttt: { round: st.round + 1, moves: [], wins: t.wins } } };
    });
  };

  let statusLabel;
  let statusClass = 'ttt-status';
  if (!session.them) {
    statusLabel = `Waiting for ${theirName} to join…`;
  } else if (st.winner) {
    const iWon = st.winner === st.mySymbol;
    statusLabel = iWon ? 'You won this round! 🎉' : `${theirName} won this round`;
    statusClass += iWon ? ' win' : ' lose';
  } else if (st.draw) {
    statusLabel = "It's a draw 🤝";
  } else if (st.myTurn) {
    statusLabel = 'Your move';
    statusClass += ' mine';
  } else {
    statusLabel = `Waiting for ${theirName}'s move…`;
  }

  return (
    <div className="card ttt-card">
      <div className="ttt-head">
        <div className="ttt-player me">
          <span className={`ttt-chip ${st.mySymbol === 'X' ? 'x' : 'o'}`}>{st.mySymbol}</span>
          <div>
            <b>You</b>
            <span className="small dim">{`${st.myWins} wins`}</span>
          </div>
        </div>
        <span className="ttt-round small dim">{`Round ${st.round + 1}`}</span>
        <div className="ttt-player them">
          <div>
            <b>{session.them ? session.them.name : 'Partner'}</b>
            <span className="small dim">{`${st.theirWins} wins`}</span>
          </div>
          <span className={`ttt-chip ${st.theirSymbol === 'X' ? 'x' : 'o'}`}>{st.theirSymbol}</span>
        </div>
      </div>

      <p className={statusClass} role="status">{statusLabel}</p>

      <div className={'ttt-board' + (st.myTurn ? ' my-turn' : '')} role="grid" aria-label="X and O board">
        {st.board.map((cell, i) => {
          const playable = !cell && st.myTurn && Boolean(session.them);
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className={
                'ttt-cell' +
                (cell === 'X' ? ' x' : cell === 'O' ? ' o' : '') +
                (winLine.has(i) ? ' win' : '') +
                (playable ? ' playable' : '')
              }
              aria-label={cell ? `Square ${i + 1}: ${cell}` : `Square ${i + 1}: empty`}
              disabled={!playable}
              onClick={() => handleMove(i)}
            >
              {cell && <span className="ttt-mark">{cell}</span>}
            </button>
          );
        })}
      </div>

      {st.over ? (
        <button type="button" className="primary" onClick={handlePlayAgain}>
          Play again
        </button>
      ) : (
        <p className="small dim ttt-hint">
          {st.iStart ? 'You start this round.' : `${theirName} starts this round.`} Three in a row wins.
        </p>
      )}
    </div>
  );
}
