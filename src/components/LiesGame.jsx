import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { newCode } from '../lib/helpers';

export default function LiesGame({ draft, setDraft }) {
  const { session, commit } = useSession();
  const { showToast } = useFeedback();

  const myLies = session.me.lies || { sets: [], guesses: {} };
  const theirLies = session.them?.lies || { sets: [], guesses: {} };
  const theirName = session.them ? session.them.name : 'your partner';

  const pendingFromThem = theirLies.sets.filter(
    (s) => myLies.guesses[s.id] === undefined,
  );
  const currentToGuess = pendingFromThem[0] || null;

  // Scores
  let myHits = 0;
  let myTotal = 0;
  theirLies.sets.forEach((s) => {
    const g = myLies.guesses[s.id];
    if (g !== undefined) {
      myTotal++;
      if (g === s.lie) myHits++;
    }
  });

  let theirHits = 0;
  let theirTotal = 0;
  myLies.sets.forEach((s) => {
    const g = theirLies.guesses[s.id];
    if (g !== undefined) {
      theirTotal++;
      if (g === s.lie) theirHits++;
    }
  });

  // Draft state for writing a new round
  const items = draft.items || ['', '', ''];
  const lieIdx = typeof draft.lie === 'number' ? draft.lie : 2;
  const canSend = items.every((t) => t.trim().length > 0);

  const updateItem = (idx, value) => {
    const next = [...items];
    next[idx] = value;
    setDraft({ ...draft, items: next, lie: lieIdx });
  };

  const handleGuess = (setId, idx) => {
    commit((cur) => {
      const curLies = cur.me.lies || { sets: [], guesses: {} };
      return {
        ...cur,
        me: {
          ...cur.me,
          lies: {
            ...curLies,
            guesses: { ...curLies.guesses, [setId]: idx },
          },
        },
      };
    });
  };

  const handleSendRound = (e) => {
    e.preventDefault();
    if (!canSend) return;
    const newSet = {
      id: newCode(),
      items: items.map((t) => t.trim()),
      lie: lieIdx,
      at: Date.now(),
    };
    setDraft({});
    commit((cur) => {
      const curLies = cur.me.lies || { sets: [], guesses: {} };
      const nextSets = [...curLies.sets, newSet].slice(-20);
      return {
        ...cur,
        me: {
          ...cur.me,
          lies: { ...curLies, sets: nextSets },
        },
      };
    });
  };

  const myFavs = session.me.favorites || [];
  const favIds = new Set(myFavs.map((f) => f.id));

  const toggleFavorite = (r) => {
    const id = `lies-${r.id}`;
    const already = favIds.has(id);
    commit((c) => {
      const curFavs = c.me.favorites || [];
      const nextFavs = already
        ? curFavs.filter((f) => f.id !== id)
        : [
            ...curFavs,
            {
              id,
              title: `${r.ownerName} · 2 Truths 1 Lie`,
              prompt: `Lie: ${r.items[r.lie]}`,
              body: r.items.filter((_, i) => i !== r.lie).join(' / '),
              at: Date.now(),
            },
          ].slice(-100);
      return { ...c, me: { ...c.me, favorites: nextFavs } };
    });
    showToast(already ? 'Removed from favorites' : 'Saved to Our Favorites');
  };

  // History: all rounds from both players that have been guessed, plus my pending ones
  const history = [
    ...theirLies.sets
      .filter((s) => myLies.guesses[s.id] !== undefined)
      .map((s) => ({
        ...s,
        owner: 'them',
        ownerName: theirName,
        guesserName: 'You',
        guess: myLies.guesses[s.id],
      })),
    ...myLies.sets.map((s) => ({
      ...s,
      owner: 'me',
      ownerName: 'You',
      guesserName: theirName,
      guess: theirLies.guesses[s.id],
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 10);

  return (
    <>
      {currentToGuess && (
        <div className="card">
          <p className="them-t">{`Spot ${theirName}'s lie`}</p>
          <h2>Which one is the lie?</h2>
          <div className="opts">
            {currentToGuess.items.map((text, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleGuess(currentToGuess.id, idx)}
              >
                {text}
              </button>
            ))}
          </div>
          {pendingFromThem.length > 1 && (
            <p className="small dim">{`${pendingFromThem.length - 1} more waiting after this.`}</p>
          )}
        </div>
      )}

      <form className="card" onSubmit={handleSendRound}>
        <p className="me-t">Your turn to trick them</p>
        <h2>2 Truths &amp; 1 Lie</h2>
        <p className="small dim">
          Write 3 things about yourself &amp; tap which one is the lie!
        </p>

        {[0, 1, 2].map((idx) => {
          const isLie = lieIdx === idx;
          return (
            <div key={idx} className="lie-row">
              <input
                value={items[idx]}
                onChange={(e) => updateItem(idx, e.target.value)}
                maxLength={140}
                placeholder={`Statement ${idx + 1}`}
                aria-label={`Statement ${idx + 1}`}
              />
              <button
                type="button"
                className={'lie-toggle' + (isLie ? ' is-lie' : '')}
                aria-pressed={isLie}
                onClick={() => setDraft({ ...draft, items, lie: idx })}
              >
                {isLie ? 'Lie' : 'Truth'}
              </button>
            </div>
          );
        })}

        <button type="submit" className="primary" disabled={!canSend}>
          {`Send to ${theirName}`}
        </button>
      </form>

      {(myTotal > 0 || theirTotal > 0) && (
        <div className="score">
          <span className="me-t">{`You spotted: ${myHits}/${myTotal}`}</span>
          <span className="them-t">{`${session.them ? session.them.name : 'Partner'} spotted: ${theirHits}/${theirTotal}`}</span>
        </div>
      )}

      {history.map((r) => {
        const answered = r.guess !== undefined;
        const hit = answered && r.guess === r.lie;
        return (
          <div
            key={r.id}
            className={
              'reveal ' +
              (r.owner === 'me' ? 'me-card' : 'them-card') +
              (hit ? ' hit' : '')
            }
          >
            <div className="reveal-head">
              <p className={r.owner === 'me' ? 'me-t' : 'them-t'}>
                {r.owner === 'me'
                  ? answered
                    ? hit
                      ? `${r.guesserName} spotted your lie ★`
                      : `${r.guesserName} fell for a truth`
                    : `Waiting for ${theirName} to guess`
                  : hit
                    ? 'You spotted the lie ★'
                    : 'You fell for a truth'}
              </p>
              {answered && (
                <button
                  type="button"
                  className="star-btn"
                  aria-label={favIds.has(`lies-${r.id}`) ? 'Remove from favorites' : 'Save to favorites'}
                  aria-pressed={favIds.has(`lies-${r.id}`)}
                  onClick={() => toggleFavorite(r)}
                >
                  {favIds.has(`lies-${r.id}`) ? '★' : '☆'}
                </button>
              )}
            </div>
            <p className="small dim">{`The lie: ${r.items[r.lie]}`}</p>
            {answered && !hit && (
              <p className="small">{`${r.guesserName} guessed: ${r.items[r.guess]}`}</p>
            )}
          </div>
        );
      })}
    </>
  );
}
