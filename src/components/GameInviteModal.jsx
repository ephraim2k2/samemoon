import { useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import {
  createRoom,
  getMyUsername,
  isValidUsernameFormat,
  listUserRooms,
  lookupRoom,
  lookupUsername,
  normalizeUsername,
  saveUserRoomRef,
  sendUserInvite,
  setRoomActiveGame,
} from '../lib/firebaseSync';
import { createSession, deduplicateRooms, migrateRecord, newCode, other } from '../lib/helpers';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { Avatar } from './Avatar';

export function GameInviteModal({ game, onClose, onStarted }) {
  const { session, enterSession } = useSession();
  const { showToast } = useFeedback();

  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [username, setUsername] = useState('');

  useEffect(() => {
    if (!game) return undefined;
    let active = true;
    setLoading(true);
    listUserRooms()
      .then((list) => {
        if (!active) return;
        const deduped = deduplicateRooms(list, session?.code);
        const withPartners = deduped.filter(
          (entry) =>
            entry.partnerName ||
            entry.partnerUid ||
            (entry.roomCode === session?.code && session?.them?.name),
        );
        setFriends(withPartners);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [game?.id, session?.code, session?.them?.name]);

  if (!game) return null;
  const gameTitle = game.label || game.title || 'Game';

  const handlePickFriend = async (entry) => {
    if (busyKey) return;
    setBusyKey(entry.roomCode);
    try {
      const targetName =
        entry.partnerName ||
        (entry.roomCode === session?.code && session?.them?.name) ||
        'your friend';

      if (entry.roomCode !== session?.code) {
        const { exists, found } = await lookupRoom(entry.roomCode);
        if (!exists || !found[entry.role]) {
          showToast('That room is no longer available.');
          setBusyKey('');
          return;
        }
        enterSession(
          createSession(
            entry.roomCode,
            entry.role,
            migrateRecord(found[entry.role]),
            found[other(entry.role)] ? migrateRecord(found[other(entry.role)]) : null,
          ),
        );
      }

      const myUsername = await getMyUsername().catch(() => '');
      await setRoomActiveGame(entry.roomCode, game.id, session.me.name).catch(() => {});
      if (entry.partnerUid) {
        await sendUserInvite(
          entry.partnerUid,
          entry.roomCode,
          session.me.name,
          myUsername,
          game.id,
          gameTitle,
        ).catch(() => {});
      }

      showToast(`Invited ${targetName} to ${gameTitle}`);
      onStarted(game);
    } catch (err) {
      console.error(err);
      showToast("Couldn't send game request.");
    } finally {
      setBusyKey('');
    }
  };

  const handleChallengeUsername = async (e) => {
    e.preventDefault();
    const cleaned = normalizeUsername(username);
    if (!isValidUsernameFormat(cleaned)) {
      showToast('Enter a valid @username.');
      return;
    }
    if (busyKey) return;
    setBusyKey('username');
    try {
      const target = await lookupUsername(cleaned);
      if (!target) {
        showToast(`No user found with @${cleaned}.`);
        return;
      }
      if (target.uid === auth.currentUser?.uid) {
        showToast("That's your own username!");
        return;
      }

      const targetNameLower = (target.displayName || '').trim().toLowerCase();
      const existing = friends.find(
        (r) =>
          (r.partnerUid && r.partnerUid === target.uid) ||
          (targetNameLower && r.partnerName?.trim().toLowerCase() === targetNameLower),
      );

      if (existing) {
        await handlePickFriend({ ...existing, partnerUid: existing.partnerUid || target.uid });
        return;
      }

      const code = newCode();
      const myName = session.me.name;
      const myUsername = await getMyUsername().catch(() => '');
      const { role, me, them } = await createRoom(code, myName);
      await saveUserRoomRef(
        code,
        role,
        myName,
        target.displayName || `@${target.username}`,
        '',
        target.uid,
      );
      await setRoomActiveGame(code, game.id, myName).catch(() => {});
      await sendUserInvite(
        target.uid,
        code,
        myName,
        myUsername,
        game.id,
        gameTitle,
      );
      enterSession(createSession(code, role, me, them));
      showToast(`Game request sent to @${target.username}!`);
      onStarted(game);
    } catch (err) {
      console.error(err);
      showToast(err?.message || "Couldn't send game request.");
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div
      className="crop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Play ${gameTitle} with someone`}
      onClick={onClose}
    >
      <div className="card game-invite-modal" onClick={(e) => e.stopPropagation()}>
        <div className="game-invite-head">
          <div>
            <p className="me-t">Send game request</p>
            <h3>Play {gameTitle}</h3>
          </div>
          <button
            type="button"
            className="chat-icon-nav"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <form className="friends-code-row" onSubmit={handleChallengeUsername}>
          <div className="username-input-inline">
            <span className="username-at" aria-hidden="true">@</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="friend_username"
              aria-label="Challenge by username"
            />
          </div>
          <button
            type="submit"
            className="primary friends-join-btn"
            disabled={Boolean(busyKey) || !isValidUsernameFormat(normalizeUsername(username))}
          >
            {busyKey === 'username' ? '…' : 'Invite'}
          </button>
        </form>

        <div className="game-invite-list">
          {loading ? (
            <p className="small dim">Loading friends…</p>
          ) : friends.length === 0 ? (
            <p className="small dim">Type a friend&apos;s @username above to challenge them.</p>
          ) : (
            friends.map((entry, idx) => {
              const isCurrent = entry.roomCode === session?.code;
              const label =
                entry.partnerName ||
                (isCurrent && session?.them?.name) ||
                'Friend';
              return (
                <button
                  key={entry.roomCode}
                  type="button"
                  className="friend-row game-invite-row"
                  disabled={Boolean(busyKey)}
                  onClick={() => handlePickFriend(entry)}
                >
                  <div className="friend-left">
                    <Avatar
                      name={label}
                      photoUrl={entry.partnerPhotoUrl || (isCurrent ? session?.them?.photoUrl : '')}
                      uid={entry.partnerUid || (isCurrent ? session?.them?.uid : '')}
                      className={`friend-avatar av-${idx % 4}`}
                    />
                    <div className="friend-info">
                      <span className="friend-name">{label}</span>
                      <span className="small dim">
                        {isCurrent ? 'Current partner' : 'Tap to challenge'}
                      </span>
                    </div>
                  </div>
                  <span className="friend-status">
                    {busyKey === entry.roomCode ? 'Sending…' : 'Play ›'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
