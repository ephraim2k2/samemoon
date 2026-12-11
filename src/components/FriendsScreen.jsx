import { useEffect, useState } from 'react';
import { clean, createSession, deduplicateRooms, migrateRecord, newCode, other, pretty } from '../lib/helpers';
import {
  cancelMatchTicket,
  createRoom,
  dismissIncomingInvite,
  findOrCreateMatch,
  getMyUsername,
  isValidUsernameFormat,
  joinRoomSeat,
  listUserRooms,
  lookupRoom,
  lookupUsername,
  normalizeUsername,
  removeUserRoom,
  saveUserRoomRef,
  sendUserInvite,
  subscribeIncomingInvites,
  subscribeMatchTicket,
} from '../lib/firebaseSync';
import { auth } from '../lib/firebase';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { Avatar } from './Avatar';

export function FriendsScreen({ onBack }) {
  const { session, enterSession } = useSession();
  const { showToast } = useFeedback();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyCode, setBusyCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);
  const [usernameQuery, setUsernameQuery] = useState('');
  const [connectBusy, setConnectBusy] = useState(false);
  const [invites, setInvites] = useState([]);
  const [inviteBusyCode, setInviteBusyCode] = useState('');

  const loadRooms = async () => {
    setLoading(true);
    try {
      const list = await listUserRooms();
      const deduped = deduplicateRooms(list, session?.code);
      const withPartners = deduped.filter(
        (entry) =>
          entry.partnerName ||
          entry.partnerUid ||
          (entry.roomCode === session?.code && session?.them?.name),
      );
      setRooms(withPartners.length > 0 ? withPartners : deduped);
    } catch (err) {
      console.error(err);
      showToast("Couldn't load your friends list.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, [session?.code, session?.them?.name]);

  useEffect(() => {
    const unsub = subscribeIncomingInvites(setInvites);
    return () => unsub();
  }, []);

  const handleOpenRoom = async (entry) => {
    if (entry.roomCode === session.code) {
      onBack();
      return;
    }
    setBusyCode(entry.roomCode);
    try {
      const { exists, found } = await lookupRoom(entry.roomCode);
      if (!exists || !found[entry.role]) {
        showToast('That room is no longer available.');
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
      onBack();
    } catch (err) {
      console.error(err);
      showToast("Couldn't switch to that room.");
    } finally {
      setBusyCode('');
    }
  };

  const handleRemove = async (e, roomCode) => {
    e.stopPropagation();
    try {
      await removeUserRoom(roomCode);
      setRooms((prev) => prev.filter((r) => r.roomCode !== roomCode));
      showToast('Removed from Friends');
    } catch (err) {
      console.error(err);
      showToast("Couldn't remove room.");
    }
  };

  const handlePairNew = async (e) => {
    e.preventDefault();
    const cleaned = clean(joinCode);
    const myName = session.me.name;

    if (cleaned && cleaned.length !== 10) {
      showToast('The invite code has 10 letters and numbers.');
      return;
    }

    setPairBusy(true);
    try {
      if (!cleaned) {
        const code = newCode();
        const { role, me, them } = await createRoom(code, myName);
        enterSession(createSession(code, role, me, them));
        showToast('New space created');
        onBack();
        return;
      }

      const { exists, found } = await lookupRoom(cleaned);
      if (!exists) {
        showToast('No room found with that code.');
        return;
      }

      const mine = ['a', 'b'].find(
        (r) => found[r] && found[r].name.toLowerCase() === myName.toLowerCase(),
      );
      const targetRole = mine || (found.b ? 'a' : 'b');
      const existing = mine ? found[mine] : null;
      const me = await joinRoomSeat(cleaned, targetRole, myName, existing);
      enterSession(
        createSession(
          cleaned,
          targetRole,
          me,
          found[other(targetRole)] ? migrateRecord(found[other(targetRole)]) : null,
        ),
      );
      setJoinCode('');
      onBack();
    } catch (err) {
      console.error(err);
      showToast("Couldn't pair right now. Try again.");
    } finally {
      setPairBusy(false);
    }
  };

  useEffect(() => {
    if (!searching) return undefined;
    const unsub = subscribeMatchTicket(async (ticket) => {
      if (ticket?.status !== 'matched') return;
      try {
        const { exists, found } = await lookupRoom(ticket.roomCode);
        if (!exists || !found.a) return;
        enterSession(
          createSession(
            ticket.roomCode,
            'a',
            migrateRecord(found.a),
            found.b ? migrateRecord(found.b) : null,
          ),
        );
        setSearching(false);
        cancelMatchTicket().catch(() => {});
        showToast(`Paired with ${ticket.matchedByName || found.b?.name || 'someone new'}!`);
        onBack();
      } catch (err) {
        console.error(err);
      }
    });
    return () => {
      unsub();
      cancelMatchTicket().catch(() => {});
    };
  }, [searching, enterSession, onBack, showToast]);

  const handleFindMatch = async () => {
    setMatchBusy(true);
    try {
      const res = await findOrCreateMatch(session.me.name);
      if (res.matched) {
        enterSession(createSession(res.roomCode, res.role, res.me, res.them));
        showToast(`Paired with ${res.them?.name || 'someone new'}!`);
        onBack();
      } else {
        setSearching(true);
      }
    } catch (err) {
      console.error(err);
      showToast("Couldn't start matchmaking. Try again.");
    } finally {
      setMatchBusy(false);
    }
  };

  const handleCancelMatch = async () => {
    setSearching(false);
    await cancelMatchTicket();
  };

  const handleConnectUsername = async (e) => {
    e.preventDefault();
    const cleaned = normalizeUsername(usernameQuery);
    if (!isValidUsernameFormat(cleaned)) {
      showToast('Enter a valid @username (3–20 letters, numbers, or _).');
      return;
    }
    setConnectBusy(true);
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
      if (
        session.them &&
        ((session.them.uid && session.them.uid === target.uid) ||
          (targetNameLower && session.them.name?.trim().toLowerCase() === targetNameLower))
      ) {
        setUsernameQuery('');
        showToast(`Already connected with @${target.username}!`);
        onBack();
        return;
      }

      const existingList = await listUserRooms().catch(() => rooms);
      const existing = existingList.find(
        (r) =>
          (r.partnerUid && r.partnerUid === target.uid) ||
          (targetNameLower && r.partnerName?.trim().toLowerCase() === targetNameLower),
      );
      if (existing) {
        setUsernameQuery('');
        showToast(`Opened your existing chat with @${target.username}`);
        await handleOpenRoom(existing);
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
      await sendUserInvite(target.uid, code, myName, myUsername);
      enterSession(createSession(code, role, me, them));
      setUsernameQuery('');
      showToast(`Invite sent to @${target.username}!`);
      onBack();
    } catch (err) {
      console.error(err);
      showToast(err?.message || "Couldn't connect right now.");
    } finally {
      setConnectBusy(false);
    }
  };

  const handleAcceptInvite = async (inv) => {
    setInviteBusyCode(inv.roomCode);
    try {
      const { exists, found } = await lookupRoom(inv.roomCode);
      if (!exists) {
        await dismissIncomingInvite(inv.roomCode);
        showToast('That invite has expired.');
        return;
      }
      const targetRole = found.b ? 'a' : 'b';
      const me = await joinRoomSeat(inv.roomCode, targetRole, session.me.name, null);
      await saveUserRoomRef(
        inv.roomCode,
        targetRole,
        session.me.name,
        inv.fromName,
        '',
        inv.fromUid || '',
      );
      await dismissIncomingInvite(inv.roomCode);
      enterSession(
        createSession(
          inv.roomCode,
          targetRole,
          me,
          found[other(targetRole)] ? migrateRecord(found[other(targetRole)]) : null,
        ),
      );
      showToast(`Connected with ${inv.fromName}!`);
      onBack();
    } catch (err) {
      console.error(err);
      showToast("Couldn't accept invite.");
    } finally {
      setInviteBusyCode('');
    }
  };

  return (
    <div className="stack friends-page">
      <div className="friends-hero">
        <div className="friends-hero-copy">
          <h2>Meet someone new</h2>
          <p>Match 1-to-1 with someone online to play games and chat.</p>
        </div>
        {searching ? (
          <div className="friends-searching">
            <span className="friends-pulse" aria-hidden="true" />
            <span>Looking for someone online…</span>
            <button type="button" className="friends-cancel-btn" onClick={handleCancelMatch}>
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="friends-match-btn"
            onClick={handleFindMatch}
            disabled={matchBusy}
          >
            {matchBusy ? 'Searching…' : 'Find someone to play'}
          </button>
        )}
      </div>

      <form className="card friends-code-card" onSubmit={handleConnectUsername}>
        <div className="friends-code-head">
          <h3>Connect by @username</h3>
        </div>
        <div className="friends-code-row">
          <div className="username-input-inline">
            <span className="username-at" aria-hidden="true">@</span>
            <input
              value={usernameQuery}
              onChange={(e) => setUsernameQuery(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="friend_username"
              aria-label="Friend username"
            />
          </div>
          <button
            type="submit"
            className="primary friends-join-btn"
            disabled={connectBusy || !isValidUsernameFormat(normalizeUsername(usernameQuery))}
          >
            {connectBusy ? '…' : 'Connect'}
          </button>
        </div>
      </form>

      {invites.length > 0 && (
        <>
          <div className="section-row-head">
            <h2>Incoming Requests</h2>
            <span className="section-more">{invites.length}</span>
          </div>
          <div className="friends-list">
            {invites.map((inv, idx) => (
              <div key={inv.roomCode} className="friend-row">
                <div className="friend-left">
                  <span className={`friend-avatar av-${idx % 4}`} aria-hidden="true">
                    {(inv.fromName || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <div className="friend-info">
                    <span className="friend-name">{inv.fromName}</span>
                    <span className="small dim">
                      {inv.fromUsername ? `@${inv.fromUsername}` : pretty(inv.roomCode)}
                    </span>
                  </div>
                </div>
                <div className="friend-right">
                  <button
                    type="button"
                    className="primary invite-accept-btn"
                    disabled={inviteBusyCode === inv.roomCode}
                    onClick={() => handleAcceptInvite(inv)}
                  >
                    {inviteBusyCode === inv.roomCode ? '…' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    className="friend-remove"
                    onClick={() => dismissIncomingInvite(inv.roomCode)}
                    aria-label="Decline request"
                    title="Decline"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-row-head">
        <h2>Your Friends</h2>
        {rooms.length > 0 && <span className="section-more">{rooms.length}</span>}
      </div>

      {loading ? (
        <div className="card">
          <p className="small dim">Loading friends…</p>
        </div>
      ) : rooms.length === 0 ? (
        <div className="card">
          <p className="small dim">No pairings yet — tap Find someone to play or enter a code below.</p>
        </div>
      ) : (
        <div className="friends-list">
          {rooms.map((entry, idx) => {
            const isCurrent = entry.roomCode === session.code;
            const label =
              entry.partnerName ||
              (isCurrent && session.them?.name) ||
              'Waiting for partner';
            const initial =
              entry.partnerName || (isCurrent && session.them?.name)
                ? label.slice(0, 1).toUpperCase()
                : '?';

            return (
              <div
                key={entry.roomCode}
                role="button"
                tabIndex={0}
                className={'friend-row' + (isCurrent ? ' current' : '')}
                onClick={() => handleOpenRoom(entry)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenRoom(entry);
                  }
                }}
              >
                <div className="friend-left">
                  <Avatar
                    name={entry.partnerName || (isCurrent && session.them?.name) ? label : '?'}
                    photoUrl={entry.partnerPhotoUrl || (isCurrent ? session.them?.photoUrl : '')}
                    uid={entry.partnerUid || (isCurrent ? session.them?.uid : '')}
                    className={`friend-avatar av-${idx % 4}`}
                  />
                  <div className="friend-info">
                    <span className="friend-name">{label}</span>
                    <span className="small dim">{pretty(entry.roomCode)}</span>
                  </div>
                </div>
                <div className="friend-right">
                  <span className={'friend-status' + (isCurrent ? ' current' : '')}>
                    {busyCode === entry.roomCode
                      ? 'Opening…'
                      : isCurrent
                        ? 'Active'
                        : 'Play ›'}
                  </span>
                  {isCurrent && session.them ? (
                    <button
                      type="button"
                      className="friend-remove"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          const code = newCode();
                          const { role, me, them } = await createRoom(code, session.me.name);
                          enterSession(createSession(code, role, me, them));
                          showToast('Unpaired — your chats are still saved');
                        } catch (err) {
                          console.error(err);
                          showToast("Couldn't unpair right now.");
                        }
                      }}
                      aria-label={`Unpair from ${label}`}
                      title="Unpair (keep chat)"
                    >
                      ×
                    </button>
                  ) : !isCurrent && (
                    <button
                      type="button"
                      className="friend-remove"
                      onClick={(e) => handleRemove(e, entry.roomCode)}
                      aria-label={`Remove ${label}`}
                      title="Remove"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <form className="card friends-code-card" onSubmit={handlePairNew}>
        <div className="friends-code-head">
          <h3>Join with a code</h3>
          <button
            type="button"
            className="section-more-btn"
            disabled={pairBusy}
            onClick={async () => {
              setJoinCode('');
              setPairBusy(true);
              try {
                const code = newCode();
                const { role, me, them } = await createRoom(code, session.me.name);
                enterSession(createSession(code, role, me, them));
                showToast('New space created');
                onBack();
              } catch (err) {
                console.error(err);
                showToast("Couldn't create room.");
              } finally {
                setPairBusy(false);
              }
            }}
          >
            + New room
          </button>
        </div>
        <div className="friends-code-row">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            maxLength={14}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="Enter 10-letter code…"
            aria-label="Invite code"
          />
          <button type="submit" className="primary friends-join-btn" disabled={pairBusy || !clean(joinCode)}>
            {pairBusy ? '…' : 'Join'}
          </button>
        </div>
      </form>
    </div>
  );
}
