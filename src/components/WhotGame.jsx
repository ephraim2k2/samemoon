import { useEffect, useRef, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  WHOT_SHAPES,
  actionLabel,
  canPlayWhotCard,
  getShapeMeta,
  getWhot,
  whotState,
} from '../lib/whot';

function WhotCardFace({ card, playable, disabled, onClick, isTop = false }) {
  const isWild = card.num === 20;
  const shape = getShapeMeta(card.shape);
  const act = actionLabel(card.num);

  return (
    <button
      type="button"
      className={
        'whot-card' +
        (isWild ? ' wild' : ` shape-${card.shape}`) +
        (playable ? ' playable' : '') +
        (isTop ? ' top-card' : '')
      }
      disabled={disabled || isTop}
      onClick={onClick}
      aria-label={isWild ? 'Whot 20 wild card' : `${shape.label} ${card.num}${act ? ` (${act})` : ''}`}
    >
      <span className="whot-corner top">{isWild ? '20' : card.num}</span>
      <span className="whot-center">
        <span className="whot-symbol" aria-hidden="true">
          {isWild ? 'W' : shape.symbol}
        </span>
        {act && <span className="whot-badge">{act}</span>}
      </span>
      <span className="whot-corner bottom">{isWild ? '20' : card.num}</span>
    </button>
  );
}

export default function WhotGame() {
  const { session, commit } = useSession();
  const { showToast, spawnConfetti } = useFeedback();
  const [wishCardIdx, setWishCardIdx] = useState(null);

  const st = whotState(session);
  const theirName = session.them ? session.them.name : 'your partner';
  const prevWinKeyRef = useRef(`${st.round}:${st.winnerRole || ''}`);

  useEffect(() => {
    setWishCardIdx(null);
  }, [st.round, st.myHand.length]);

  useEffect(() => {
    const key = `${st.round}:${st.winnerRole || ''}`;
    if (st.winnerRole === session.role && prevWinKeyRef.current !== key) {
      spawnConfetti();
    }
    prevWinKeyRef.current = key;
  }, [st.round, st.winnerRole, session.role, spawnConfetti]);

  const submitMove = (moveStr, wonNow = false) => {
    commit((cur) => {
      const w = getWhot(cur.me);
      const moves = w.round === st.round ? w.moves : [];
      if (moves.length >= 250) return cur;
      return {
        ...cur,
        me: {
          ...cur.me,
          whot: {
            round: st.round,
            moves: [...moves, moveStr],
            wins: w.wins + (wonNow ? 1 : 0),
          },
        },
      };
    });
  };

  const handlePlayCard = (idx, card) => {
    if (!session.them || !st.myTurn || st.over) return;
    if (!canPlayWhotCard(card, st.topCard, st.activeShape)) return;

    if (card.num === 20) {
      setWishCardIdx(idx);
      return;
    }

    const wonNow = st.myHand.length === 1;
    submitMove(`p:${idx}`, wonNow);
    if (wonNow) {
      showToast('Check! You won this round of Whot! 🎉');
    } else if (st.myHand.length === 2) {
      showToast('Last card!');
    }
  };

  const handleChooseWish = (shapeId) => {
    if (wishCardIdx === null) return;
    const wonNow = st.myHand.length === 1;
    const idx = wishCardIdx;
    setWishCardIdx(null);
    submitMove(`p:${idx}:${shapeId}`, wonNow);
    if (wonNow) {
      showToast('Check! You won this round of Whot! 🎉');
    }
  };

  const handleDraw = () => {
    if (!session.them || !st.myTurn || st.over) return;
    if (st.marketCount === 0 && st.discardCount <= 1) {
      showToast('No cards left in the market!');
      return;
    }
    submitMove('d', false);
  };

  const handlePlayAgain = () => {
    if (!st.over) return;
    commit((cur) => {
      const w = getWhot(cur.me);
      if (w.round > st.round) return cur;
      return {
        ...cur,
        me: { ...cur.me, whot: { round: st.round + 1, moves: [], wins: w.wins } },
      };
    });
  };

  const activeShapeMeta = getShapeMeta(st.activeShape);

  let statusLabel = '';
  let statusClass = 'ttt-status';
  if (!session.them) {
    statusLabel = `Waiting for ${theirName} to join…`;
  } else if (st.winnerRole) {
    const iWon = st.winnerRole === session.role;
    statusLabel = iWon ? 'You won this round! 🎉' : `${theirName} won this round`;
    statusClass += iWon ? ' win' : ' lose';
  } else if (st.myTurn) {
    statusLabel = 'Your turn — play a matching card or draw';
    statusClass += ' mine';
  } else {
    statusLabel = `Waiting for ${theirName}…`;
  }

  let lastActionText = '';
  if (st.lastAction) {
    const actor = st.lastAction.by === session.role ? 'You' : theirName;
    if (st.lastAction.type === 'draw') {
      lastActionText = `${actor} went to market (+${st.lastAction.count})`;
    } else if (st.lastAction.card) {
      const c = st.lastAction.card;
      if (c.num === 20 && st.lastAction.wish) {
        const w = getShapeMeta(st.lastAction.wish);
        lastActionText = `${actor} played Whot (20) & asked for ${w.symbol} ${w.label}`;
      } else {
        const s = getShapeMeta(c.shape);
        const act = actionLabel(c.num);
        lastActionText = `${actor} played ${s.symbol} ${c.num}${act ? ` · ${act}` : ''}`;
      }
    }
  }

  return (
    <div className="card whot-wrap">
      <div className="ttt-head">
        <div className="ttt-player me">
          <span className="ttt-chip x">W</span>
          <div>
            <b>You</b>
            <span className="small dim">{`${st.myWins} wins · ${st.myHand.length} cards`}</span>
          </div>
        </div>
        <span className="ttt-round small dim">{`Round ${st.round + 1}`}</span>
        <div className="ttt-player them">
          <div>
            <b>{session.them ? session.them.name : 'Partner'}</b>
            <span className="small dim">{`${st.theirWins} wins · ${st.theirCount} cards`}</span>
          </div>
          <span className="ttt-chip o">{st.theirCount}</span>
        </div>
      </div>

      <p className={statusClass} role="status">{statusLabel}</p>

      <div className="whot-opponent-row" aria-label={`${theirName} has ${st.theirCount} cards`}>
        <div className="whot-opponent-fan">
          {Array.from({ length: Math.min(st.theirCount, 8) }).map((_, i) => (
            <span key={i} className="whot-mini-back" aria-hidden="true" />
          ))}
        </div>
        {st.theirCount === 1 && !st.over && (
          <span className="whot-last-pill">Last card!</span>
        )}
      </div>

      <div className="whot-table">
        <button
          type="button"
          className={'whot-market-pile' + (st.myTurn && !st.over ? ' playable' : '')}
          onClick={handleDraw}
          disabled={!session.them || !st.myTurn || st.over}
          aria-label={`Draw from market (${st.marketCount} cards left)`}
        >
          <span className="whot-back-logo">WHOT</span>
          <span className="whot-pile-count">{`Market (${st.marketCount})`}</span>
        </button>

        <div className="whot-play-pile">
          <WhotCardFace card={st.topCard} isTop />
          <span className={`whot-active-shape shape-${st.activeShape}`}>
            {`${activeShapeMeta.symbol} ${activeShapeMeta.label}`}
          </span>
        </div>
      </div>

      {lastActionText && <p className="whot-last-action small dim">{lastActionText}</p>}

      {wishCardIdx !== null && (
        <div className="whot-wish-box" role="dialog" aria-label="Choose a shape">
          <p className="whot-wish-title">Pick the shape you want:</p>
          <div className="whot-wish-grid">
            {WHOT_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`whot-wish-btn shape-${s.id}`}
                onClick={() => handleChooseWish(s.id)}
              >
                <span aria-hidden="true">{s.symbol}</span>
                <span>{s.label}</span>
              </button>
            ))}
          </div>
          <button type="button" className="ghost small-btn" onClick={() => setWishCardIdx(null)}>
            Cancel
          </button>
        </div>
      )}

      <div className="whot-hand-head">
        <span className="small dim">{`Your hand (${st.myHand.length})`}</span>
        {st.myHand.length === 1 && !st.over && <span className="whot-last-pill">Last card!</span>}
      </div>

      <div className="whot-hand" role="list" aria-label="Your Whot cards">
        {st.myHand.map((card, idx) => {
          const playable = Boolean(session.them) && st.myTurn && !st.over && canPlayWhotCard(card, st.topCard, st.activeShape);
          return (
            <WhotCardFace
              key={card.id}
              card={card}
              playable={playable}
              disabled={!playable}
              onClick={() => handlePlayCard(idx, card)}
            />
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
