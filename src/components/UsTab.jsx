import { useEffect, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import {
  claimUsername,
  getMyUsername,
  isValidUsernameFormat,
  linkEmailAccount,
  normalizeUsername,
  saveUserRoomRef,
} from '../lib/firebaseSync';
import { PasswordInput } from './PasswordInput';
import { newCode } from '../lib/helpers';
import { getNotificationPermission, requestNotificationPermission } from '../lib/notify';

export default function UsTab() {
  const { session, commit, authUser, refreshAuthUser, now } = useSession();
  const { showToast } = useFeedback();

  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');
  const [unlockAt, setUnlockAt] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [savingAuth, setSavingAuth] = useState(false);
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());
  const [myUsername, setMyUsername] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  useEffect(() => {
    let active = true;
    getMyUsername()
      .then((u) => {
        if (!active || !u) return;
        setMyUsername(u);
        setUsernameInput(u);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

  const myNotes = (session.me.notes || []).filter((n) => n.kind !== 'opened');
  const myOpenedIds = new Set(
    (session.me.notes || []).filter((n) => n.kind === 'opened').map((n) => n.targetId),
  );
  const theirNotes = (session.them?.notes || []).filter((n) => n.kind !== 'opened');
  const theirName = session.them ? session.them.name : 'your partner';

  const handleSendNote = (e) => {
    e.preventDefault();
    if (!label.trim() || !body.trim()) return;
    const unlockTs = unlockAt ? new Date(unlockAt).getTime() : 0;
    const note = {
      id: newCode(),
      label: label.trim(),
      body: body.trim(),
      unlockAt: Number.isFinite(unlockTs) ? unlockTs : 0,
      at: Date.now(),
    };
    setLabel('');
    setBody('');
    setUnlockAt('');
    commit((cur) => ({
      ...cur,
      me: {
        ...cur.me,
        notes: [...(cur.me.notes || []), note].slice(-50),
      },
    }));
    showToast(`Sealed note sent to ${theirName}`);
  };

  const handleUnseal = (noteId) => {
    if (myOpenedIds.has(noteId)) return;
    commit((cur) => ({
      ...cur,
      me: {
        ...cur.me,
        notes: [
          ...(cur.me.notes || []),
          { id: `open-${noteId}`, kind: 'opened', targetId: noteId, at: Date.now() },
        ].slice(-50),
      },
    }));
  };

  const allFavorites = [...(session.me.favorites || []), ...(session.them?.favorites || [])]
    .reduce((acc, fav) => {
      if (!acc.some((x) => x.id === fav.id)) acc.push(fav);
      return acc;
    }, [])
    .sort((a, b) => (b.at || 0) - (a.at || 0));

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      showToast('Use a valid email and a password of 6+ characters.');
      return;
    }
    setSavingAuth(true);
    try {
      await linkEmailAccount(email.trim(), password);
      await saveUserRoomRef(session.code, session.role);
      refreshAuthUser();
      setEmail('');
      setPassword('');
      showToast('Your space is saved to your email.');
    } catch (err) {
      console.error(err);
      showToast(err?.message || 'Could not save account. Try another email.');
    } finally {
      setSavingAuth(false);
    }
  };

  const handleSaveUsername = async (e) => {
    e.preventDefault();
    const cleaned = normalizeUsername(usernameInput);
    if (!isValidUsernameFormat(cleaned)) {
      showToast('Use 3–20 lowercase letters, numbers, or underscores.');
      return;
    }
    setSavingUsername(true);
    try {
      const saved = await claimUsername(cleaned, session.me.name);
      setMyUsername(saved);
      setUsernameInput(saved);
      showToast(`Your username is now @${saved}`);
    } catch (err) {
      console.error(err);
      showToast(err?.message || "Couldn't save username.");
    } finally {
      setSavingUsername(false);
    }
  };

  return (
    <>
      <form className="card" onSubmit={handleSaveUsername}>
        <div className="username-card-head">
          <div>
            <p className="me-t">Connect handle</p>
            <h2>Your @username</h2>
          </div>
          {myUsername && (
            <button
              type="button"
              className="banner-pill-btn"
              onClick={() => {
                navigator.clipboard?.writeText(`@${myUsername}`).catch(() => {});
                showToast(`Copied @${myUsername}`);
              }}
            >
              Copy @{myUsername}
            </button>
          )}
        </div>
        <p className="small dim">
          Share your username so friends can connect with you directly — no link needed.
        </p>
        <div className="username-input-row">
          <span className="username-at" aria-hidden="true">@</span>
          <input
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            maxLength={20}
            placeholder="choose_username"
            aria-label="Username"
            autoCapitalize="none"
            autoCorrect="off"
          />
          <button
            type="submit"
            className="primary"
            disabled={savingUsername || !isValidUsernameFormat(normalizeUsername(usernameInput))}
          >
            {savingUsername ? 'Saving…' : myUsername ? 'Update' : 'Claim'}
          </button>
        </div>
      </form>

      {theirNotes.length > 0 && (
        <div className="card">
          <p className="them-t">{`Notes from ${theirName}`}</p>
          {theirNotes
            .slice()
            .sort((a, b) => b.at - a.at)
            .map((n) => {
              const opened = myOpenedIds.has(n.id);
              const lockedByTime = n.unlockAt && n.unlockAt > now;
              return (
                <div key={n.id} className={'reveal them-card' + (opened ? ' hit' : '')}>
                  <p className="small them-t">{n.label}</p>
                  {opened ? (
                    <p>{n.body}</p>
                  ) : lockedByTime ? (
                    <p className="small dim">
                      {`Sealed until ${new Date(n.unlockAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`}
                    </p>
                  ) : (
                    <button type="button" onClick={() => handleUnseal(n.id)}>
                      Unseal note
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      )}

      <form className="card" onSubmit={handleSendNote}>
        <p className="me-t">Open when…</p>
        <h2>Leave a sealed note</h2>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={60}
          placeholder="e.g. Open when you miss me"
          aria-label="When to open"
          required
        />
        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder="Write something for them to unseal…"
          aria-label="Note message"
          required
        />
        <label className="small dim">
          Optional unlock time (leave blank to open anytime)
          <input
            type="datetime-local"
            value={unlockAt}
            onChange={(e) => setUnlockAt(e.target.value)}
          />
        </label>
        <button type="submit" className="primary" disabled={!label.trim() || !body.trim()}>
          {`Seal & send to ${theirName}`}
        </button>
        {myNotes.length > 0 && (
          <p className="small dim">{`${myNotes.length} sealed note(s) sent`}</p>
        )}
      </form>

      <div className="card">
        <p className="dim small">Saved moments</p>
        <h2>Our Favorites</h2>
        {allFavorites.length === 0 ? (
          <p className="small dim">
            Tap ☆ on any Truth or dare or 2 Truths 1 Lie card to pin it here.
          </p>
        ) : (
          allFavorites.map((fav) => (
            <div key={fav.id} className="reveal hit">
              <p className="small dim">{fav.title}</p>
              <p className="small">{fav.prompt}</p>
              <p>{fav.body}</p>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <p className="dim small">Alerts</p>
        <h2>Turn notifications</h2>
        {notifPerm === 'granted' ? (
          <p className="small me-t">Notifications are on 🔔 — we&apos;ll ping you when you minimize.</p>
        ) : notifPerm === 'denied' ? (
          <p className="small dim">
            Notifications are blocked in your browser settings. Enable them there if you want turn alerts.
          </p>
        ) : notifPerm === 'unsupported' ? (
          <p className="small dim">This browser does not support web notifications.</p>
        ) : (
          <button
            type="button"
            onClick={async () => {
              const res = await requestNotificationPermission();
              setNotifPerm(res);
              if (res === 'granted') showToast('Turn notifications enabled 🔔');
            }}
          >
            Enable turn alerts 🔔
          </button>
        )}
      </div>

      <div className="card">
        <p className="dim small">Backup</p>
        <h2>Save your space</h2>
        {authUser && !authUser.isAnonymous && authUser.email ? (
          <p className="small me-t">{`Saved to ${authUser.email}`}</p>
        ) : (
          <form className="stack" onSubmit={handleSaveAccount}>
            <p className="small dim">
              Link an email &amp; password so you can sign back in if you switch phones.
            </p>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email"
              autoComplete="email"
              required
            />
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (6+ characters)"
              autoComplete="new-password"
              minLength={6}
              required
            />
            <button type="submit" disabled={savingAuth}>
              {savingAuth ? 'Saving…' : 'Save with email'}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
