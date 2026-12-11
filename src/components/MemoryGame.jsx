import { useEffect, useRef, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { getMemory, memoryState } from '../lib/memory';

export default function MemoryGame() {
  const { session, commit } = useSession();
  const { showToast, spawnConfetti } = useFeedback();

  const st = memoryState(session);
  const theirName = session.them ? session.them.name : 'your partner';

  const [firstPick, setFirstPick] = useState(null);
  const [revealPair, setRevealPair] = useState(null);
  const revealTimerRef = useRef(null);
  const seenMismatchSeqRef = useRef(st.lastMismatch?.seq || 0);
  const prevWinKeyRef = useRef(`${st.round}:${st.winner || ''}`);

  useEffect(() => {
    setFirstPick(null);
    setRevealPair(null);
  }, [st.round]);

  useEffect(() => {
    const seq = st.lastMismatch?.seq || 0;
    if (seq > seenMismatchSeqRef.current && st.lastMismatch) {
      seenMismatchSeqRef.current = seq;
      setRevealPair([st.lastMismatch.first, st.lastMismatch.second]);
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(() => {
        setRevealPair(null);
      }, 1100);
    }
  }, [st.lastMismatch?.seq]);

  useEffect(() => () => clearTimeout(revealTimerRef.current), []);

  useEffect(() => {
    const key = `${st.round}:${st.winner || ''}`;
    if (st.winner && st.winner !== 'draw' && prevWinKeyRef.current !== key) {
      spawnConfetti();
    }
    prevWinKeyRef.current = key;
  }, [st.round, st.winner, spawnConfetti]);

  const handleFlip = (i) => {
    if (!session.them || !st.myTurn || st.over || revealPair) return;
    if (st.matched.has(i) || firstPick === i) return;

    if (firstPick === null) {
      setFirstPick(i);
      return;
    }

    const first = firstPick;
    const second = i;
    setFirstPick(null);
    const isMatch = st.deck[first] === st.deck[second];
    const encoded = first * 16 + second;

    if (!isMatch) {
      setRevealPair([first, second]);
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(() => {
        setRevealPair(null);
      }, 1100);
    }

    commit((cur) => {
      const m = getMemory(cur.me);
      const turns = m.round === st.round ? m.turns : [];
      if (turns.length >= 60) return cur;
      return {
        ...cur,
        me: {
          ...cur.me,
          memory: { round: st.round, turns: [...turns, encoded] },
        },
      };
    });

    if (isMatch && st.matched.size + 2 === 16) {
      const nextMy = st.myScore + 1;
      if (nextMy > st.theirScore) showToast('You won Memory Match!');
    }
  };

  const handlePlayAgain = () => {
    if (!st.over) return;
    commit((cur) => {
      const m = getMemory(cur.me);
      if (m.round > st.round) return cur;
      return {
        ...cur,
        me: { ...cur.me, memory: { round: st.round + 1, turns: [] } },
      };
    });
  };

  let statusLabel;
  let statusClass = 'ttt-status';
  if (!session.them) {
    statusLabel = `Waiting for ${theirName} to join…`;
  } else if (st.over) {
    if (st.winner === 'draw') {
      statusLabel = "It's a 4–4 tie!";
    } else if (st.winner === session.role) {
      statusLabel = `You won ${st.myScore}–${st.theirScore}!`;
      statusClass += ' win';
    } else {
      statusLabel = `${theirName} won ${st.theirScore}–${st.myScore}`;
      statusClass += ' lose';
    }
  } else if (revealPair) {
    statusLabel = 'Not a match — memorize those spots!';
  } else if (st.myTurn) {
    statusLabel = firstPick !== null ? 'Pick your second card' : 'Your turn — flip a card';
    statusClass += ' mine';
  } else {
    statusLabel = `Waiting for ${theirName}'s turn…`;
  }

  return (
    <div className="card ttt-card">
      <div className="ttt-head">
        <div className="ttt-player me">
          <span className="ttt-chip x">{st.myScore}</span>
          <div>
            <b>You</b>
            <span className="small dim">pairs</span>
          </div>
        </div>
        <span className="ttt-round small dim">{`Round ${st.round + 1}`}</span>
        <div className="ttt-player them">
          <div>
            <b>{session.them ? session.them.name : 'Partner'}</b>
            <span className="small dim">pairs</span>
          </div>
          <span className="ttt-chip o">{st.theirScore}</span>
        </div>
      </div>

      <p className={statusClass} role="status">{statusLabel}</p>

      <div className="mem-grid" role="grid" aria-label="Memory Match board">
        {st.deck.map((symbol, i) => {
          const isMatched = st.matched.has(i);
          const isPicked = firstPick === i;
          const isMismatch = revealPair && (revealPair[0] === i || revealPair[1] === i);
          const faceUp = isMatched || isPicked || isMismatch;
          const canFlip =
            !faceUp && st.myTurn && !st.over && !revealPair && Boolean(session.them);

          return (
            <button
              key={i}
              type="button"
              className={
                'mem-card' +
                (faceUp ? ' up' : '') +
                (isMatched ? ' matched' : '') +
                (isMismatch ? ' mismatch' : '') +
                (canFlip ? ' playable' : '')
              }
              disabled={!canFlip}
              onClick={() => handleFlip(i)}
              aria-label={faceUp ? symbol : `Face-down card ${i + 1}`}
            >
              <span className="mem-face">{faceUp ? symbol : '?'}</span>
            </button>
          );
        })}
      </div>

      {st.over && (
        <button type="button" className="primary" onClick={handlePlayAgain}>
          Play again
        </button>
      )}
    </div>
  );
}
