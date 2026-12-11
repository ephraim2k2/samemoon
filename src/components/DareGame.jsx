import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { newCode } from '../lib/helpers';

export default function DareGame({ draft, setDraft }) {
  const { session, commit } = useSession();
  const { showToast } = useFeedback();

  const mine = session.me.dare || [];
  const theirs = session.them?.dare || [];

  const myTurns = mine.filter((t) => t.kind !== 'ask');
  const theirTurns = theirs.filter((t) => t.kind !== 'ask');

  const aTurns = session.role === 'a' ? myTurns : theirTurns;
  const bTurns = session.role === 'a' ? theirTurns : myTurns;
  const doneA = aTurns.filter((t) => t.done).length;
  const doneB = bTurns.filter((t) => t.done).length;
  const turnRole = doneA <= doneB ? 'a' : 'b';
  const myTurn = turnRole === session.role;

  const activeList = myTurn ? myTurns : theirTurns;
  const cur = activeList.find((t) => !t.done);
  const theirName = session.them ? session.them.name : 'your partner';

  // Look up partner-written prompt for any turn by its id
  const allAsks = [...mine, ...theirs].filter((t) => t.kind === 'ask');
  const getPromptFor = (turn) => {
    if (!turn) return '';
    if (turn.prompt) return turn.prompt;
    const ask = allAsks.find((x) => x.targetId === turn.id);
    return ask ? ask.prompt : '';
  };

  const curPrompt = getPromptFor(cur);
  const replyText = draft.reply || '';
  const askText = draft.ask || '';

  const handleChooseType = (type) => {
    commit((c) => {
      const nextDare = [
        ...(c.me.dare || []),
        { id: newCode(), type, done: false, reply: '', at: Date.now() },
      ].slice(-120);
      return { ...c, me: { ...c.me, dare: nextDare } };
    });
  };

  const handleSendPrompt = (e) => {
    e.preventDefault();
    if (!cur || !askText.trim()) return;
    const text = askText.trim();
    setDraft({});
    commit((c) => {
      const nextDare = [
        ...(c.me.dare || []),
        { id: newCode(), kind: 'ask', targetId: cur.id, prompt: text, at: Date.now() },
      ].slice(-120);
      return { ...c, me: { ...c.me, dare: nextDare } };
    });
    showToast(`Sent ${cur.type} to ${theirName}!`);
  };

  const handleSubmitReply = (reply) => {
    if (!cur) return;
    setDraft({});
    commit((c) => {
      const nextDare = (c.me.dare || []).map((t) =>
        t.id === cur.id ? { ...t, reply, done: true, at: Date.now() } : t,
      );
      return { ...c, me: { ...c.me, dare: nextDare } };
    });
  };

  const myFavs = session.me.favorites || [];
  const favIds = new Set(myFavs.map((f) => f.id));

  const toggleFavorite = (t) => {
    const id = `dare-${t.id || t.at || 0}`;
    const already = favIds.has(id);
    const prompt = getPromptFor(t);
    commit((c) => {
      const curFavs = c.me.favorites || [];
      const nextFavs = already
        ? curFavs.filter((f) => f.id !== id)
        : [
            ...curFavs,
            {
              id,
              title: `${t.who === 'your partner' ? 'Partner' : t.who} · ${t.type}`,
              prompt,
              body: t.reply || 'Done',
              at: Date.now(),
            },
          ].slice(-100);
      return { ...c, me: { ...c.me, favorites: nextFavs } };
    });
    showToast(already ? 'Removed from favorites' : 'Saved to Our Favorites');
  };

  const history = [
    ...myTurns.map((t) => ({ ...t, who: 'You', cls: 'me-t' })),
    ...theirTurns.map((t) => ({ ...t, who: theirName, cls: 'them-t' })),
  ]
    .filter((t) => t.done)
    .sort((x, y) => (y.at || 0) - (x.at || 0))
    .slice(0, 8);

  return (
    <>
      <div className="card">
        <p className={myTurn ? 'me-t' : 'them-t'}>
          {myTurn ? 'Your turn' : session.them ? `${session.them.name}'s turn` : "Your partner's turn"}
        </p>

        {/* Step 1: Current player chooses Truth or Dare */}
        {!cur && myTurn && (
          <>
            <h2>Truth or dare?</h2>
            <p className="small dim">
              {`Pick one, and ${theirName} will write the ${' '}question or dare for you!`}
            </p>
            <div className="row">
              {['truth', 'dare'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={type === 'truth' ? 'choice-truth' : 'choice-dare'}
                  onClick={() => handleChooseType(type)}
                >
                  {type === 'truth' ? '💬 Truth' : '⚡ Dare'}
                </button>
              ))}
            </div>
          </>
        )}

        {!cur && !myTurn && (
          <p className="dim">
            {session.them
              ? `Waiting for ${session.them.name} to pick Truth or Dare.`
              : 'Their turn begins once they join.'}
          </p>
        )}

        {/* Step 2: Partner writes the Truth question or Dare */}
        {cur && !myTurn && !curPrompt && (
          <form className="stack" onSubmit={handleSendPrompt}>
            <h2>
              {`${theirName} picked ${cur.type === 'truth' ? 'Truth 💬' : 'Dare ⚡'}!`}
            </h2>
            <p className="small dim">
              {cur.type === 'truth'
                ? `Write a truth question for ${theirName} to answer:`
                : `Give ${theirName} a dare to do:`}
            </p>
            <textarea
              rows={3}
              maxLength={300}
              value={askText}
              onChange={(e) => setDraft({ ...draft, ask: e.target.value })}
              placeholder={
                cur.type === 'truth'
                  ? 'Ask them anything…'
                  : 'Tell them what to do…'
              }
              aria-label={`Write a ${cur.type} for ${theirName}`}
              required
            />
            <button type="submit" className="primary" disabled={!askText.trim()}>
              {`Send ${cur.type} to ${theirName}`}
            </button>
          </form>
        )}

        {cur && !myTurn && curPrompt && (
          <>
            <p className="small dim">{`${cur.type === 'truth' ? 'Truth' : 'Dare'} you sent`}</p>
            <p className="big">{curPrompt}</p>
            <p className="dim small">{`Waiting for ${theirName} to finish…`}</p>
          </>
        )}

        {/* Step 3: Current player waits for prompt, then answers */}
        {cur && myTurn && !curPrompt && (
          <>
            <h2>{`You picked ${cur.type === 'truth' ? 'Truth 💬' : 'Dare ⚡'}`}</h2>
            <p className="dim small">
              {`Waiting for ${theirName} to write your ${cur.type}…`}
            </p>
          </>
        )}

        {cur && myTurn && curPrompt && (
          <>
            <p className="small dim">
              {`${theirName} asks (${cur.type === 'truth' ? 'Truth' : 'Dare'})`}
            </p>
            <p className="big">{curPrompt}</p>
            <textarea
              id="reply"
              rows={3}
              maxLength={600}
              aria-label="Your reply"
              value={replyText}
              placeholder={
                cur.type === 'truth'
                  ? 'Type your honest answer…'
                  : 'Add a note (or send proof in your chat app)'
              }
              onChange={(e) => setDraft({ ...draft, reply: e.target.value })}
            />
            <button
              type="button"
              className="primary"
              disabled={cur.type === 'truth' && !replyText.trim()}
              onClick={() => handleSubmitReply(replyText.trim())}
            >
              {cur.type === 'truth' ? 'Send answer' : 'Dare done'}
            </button>
          </>
        )}
      </div>

      {history.map((t, idx) => {
        const favId = `dare-${t.id || t.at || 0}`;
        const isFav = favIds.has(favId);
        const prompt = getPromptFor(t);
        return (
          <div
            key={t.id || `${t.type}-${t.at || idx}`}
            className={'reveal ' + (t.cls === 'me-t' ? 'me-card' : 'them-card')}
          >
            <div className="reveal-head">
              <p className={t.cls}>{`${t.who === 'your partner' ? 'Partner' : t.who} · ${t.type}`}</p>
              <button
                type="button"
                className="star-btn"
                aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
                aria-pressed={isFav}
                onClick={() => toggleFavorite(t)}
              >
                {isFav ? '★' : '☆'}
              </button>
            </div>
            {prompt && <p className="small dim">{prompt}</p>}
            <p>{t.reply || 'Done ✓'}</p>
          </div>
        );
      })}
    </>
  );
}
