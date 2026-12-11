import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { bumpStreak, clean, migrateRecord, other, store, validRecord } from '../lib/helpers';
import { auth } from '../lib/firebase';
import {
  ensureSignedIn,
  getMyProfilePhoto,
  publishMyAvatar,
  savePlayerRecord,
  saveUserRoomRef,
  subscribeRoomPlayers,
  subscribeUserAvatar,
  touchPresence,
} from '../lib/firebaseSync';
import { sendTurnNotification } from '../lib/notify';
import { useFeedback } from './FeedbackContext';

const SessionContext = createContext(null);

export const linkedCode = () => clean(window.location.hash.slice(1));

export function SessionProvider({ children }) {
  const { showToast, spawnHearts } = useFeedback();

  const [initialBoot] = useState(() => {
    const saved = store.get();
    const code = linkedCode();
    if (saved && saved.me && validRecord(saved.me) && (!code || code === saved.code)) {
      return {
        session: {
          ...saved,
          me: migrateRecord(saved.me),
          them: saved.them ? migrateRecord(saved.them) : null,
        },
        initialCode: '',
      };
    }
    return { session: null, initialCode: code };
  });

  const [session, setSession] = useState(initialBoot.session);
  const [activeGame, setActiveGame] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [netUp, setNetUp] = useState(false);
  const [authUser, setAuthUser] = useState(() => auth.currentUser);

  const sessionRef = useRef(session);
  sessionRef.current = session;

  const refreshAuthUser = useCallback(() => {
    setAuthUser(auth.currentUser ? { ...auth.currentUser } : null);
  }, []);

  const enterSession = useCallback((nextSession) => {
    sessionRef.current = nextSession;
    store.set(nextSession);
    setSession(nextSession);
    setActiveGame(null);
    saveUserRoomRef(
      nextSession.code,
      nextSession.role,
      nextSession.me?.name || '',
      nextSession.them?.name || '',
      nextSession.them?.photoUrl || '',
      nextSession.them?.uid || '',
    ).catch(() => {});
    refreshAuthUser();
  }, [refreshAuthUser]);

  const leaveSession = useCallback(() => {
    sessionRef.current = null;
    setSession(null);
    setActiveGame(null);
    store.set(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  const openSharedGame = useCallback((gameId) => {
    const id = gameId || '';
    setActiveGame(id ? { id } : null);
  }, []);

  const updateCursor = useCallback((gameId, to) => {
    const cur = sessionRef.current;
    if (!cur) return;
    const next = { ...cur, at: { ...cur.at, [gameId]: to } };
    sessionRef.current = next;
    store.set(next);
    setSession(next);
  }, []);

  const commit = useCallback((updater) => {
    const cur = sessionRef.current;
    if (!cur) return;
    const updated = updater(cur);
    const withStreak = bumpStreak(updated.me);
    const next = {
      ...updated,
      me: {
        ...withStreak,
        rev: Math.max(withStreak.rev + 1, Date.now()),
      },
    };
    sessionRef.current = next;
    store.set(next);
    setSession(next);
    savePlayerRecord(next.code, next.role, next.me).catch((err) => {
      console.error('Failed to sync to Firestore:', err);
    });
  }, []);

  // Periodic clock tick for SkyBar & reset title when returning to app
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    const onVisible = () => {
      if (!document.hidden) document.title = 'Same Moon';
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Firestore real-time room listener
  const sessionKey = session ? `${session.code}:${session.role}` : null;
  useEffect(() => {
    if (!sessionKey) {
      setNetUp(false);
      return;
    }

    let cancelled = false;
    let unsub = null;
    let beat = null;

    const pingPresence = () => {
      if (cancelled || document.hidden || !sessionRef.current) return;
      touchPresence(sessionRef.current.code, sessionRef.current.role).catch(() => {});
    };

    const onVisible = () => {
      if (!document.hidden) pingPresence();
    };

    (async () => {
      try {
        await ensureSignedIn();
        refreshAuthUser();
        if (cancelled || !sessionRef.current) return;

        pingPresence();
        beat = setInterval(pingPresence, 25000);
        document.addEventListener('visibilitychange', onVisible);

        unsub = subscribeRoomPlayers(sessionRef.current.code, (players) => {
          if (cancelled || !sessionRef.current) return;
          setNetUp(true);
          const cur = sessionRef.current;
          const myRemote = players[cur.role];
          const theirRemote = players[other(cur.role)];

          let changed = false;
          let nextMe = cur.me;
          let nextThem = cur.them;
          let nextSeenNudge = cur.seenNudge || 0;
          let nextSeenPingAt = cur.seenPingAt || 0;

          if (myRemote && myRemote.rev > cur.me.rev) {
            nextMe = myRemote;
            changed = true;
          }

          if (theirRemote && (!cur.them || theirRemote.rev > cur.them.rev)) {
            const first = !cur.them;
            nextThem = theirRemote;
            changed = true;

            let notified = false;
            if (theirRemote.nudge > nextSeenNudge) {
              if (Date.now() - theirRemote.nudge < 864e5) {
                spawnHearts();
                showToast(`${theirRemote.name} sent you a heart`);
                sendTurnNotification('Same Moon ♥', `${theirRemote.name} sent you a heart`);
                notified = true;
              }
              nextSeenNudge = theirRemote.nudge;
            }
            if (theirRemote.pingNote?.at && theirRemote.pingNote.at > nextSeenPingAt) {
              if (Date.now() - theirRemote.pingNote.at < 864e5) {
                sendTurnNotification('Same Moon', `${theirRemote.name}: ${theirRemote.pingNote.text}`);
                notified = true;
              }
              nextSeenPingAt = theirRemote.pingNote.at;
            }
            if (first) {
              showToast(`${theirRemote.name} is in the game`);
              saveUserRoomRef(
                cur.code,
                cur.role,
                nextMe?.name || '',
                theirRemote.name || '',
                theirRemote.photoUrl || '',
                theirRemote.uid || '',
              ).catch(() => {});
              if (!notified) {
                sendTurnNotification('Same Moon', `${theirRemote.name} joined your space!`);
                notified = true;
              }
            } else if ((theirRemote.photoUrl || '') !== (cur.them?.photoUrl || '')) {
              saveUserRoomRef(
                cur.code,
                cur.role,
                nextMe?.name || '',
                theirRemote.name || '',
                theirRemote.photoUrl || '',
                theirRemote.uid || '',
              ).catch(() => {});
            } else if (!notified && cur.them) {
              sendTurnNotification(
                'Your move on Same Moon',
                `${theirRemote.name} just played — it's your turn!`,
              );
            }

            if (typeof document !== 'undefined' && document.hidden) {
              document.title = '(•) Your move · Same Moon';
            }
          } else if (
            theirRemote &&
            cur.them &&
            ((theirRemote.lastSeenAt && theirRemote.lastSeenAt !== cur.them.lastSeenAt) ||
              (theirRemote.chatSeenAt && theirRemote.chatSeenAt !== cur.them.chatSeenAt) ||
              (theirRemote.photoUrl || '') !== (cur.them.photoUrl || ''))
          ) {
            nextThem = {
              ...cur.them,
              ...(theirRemote.lastSeenAt ? { lastSeenAt: theirRemote.lastSeenAt } : {}),
              ...(theirRemote.chatSeenAt ? { chatSeenAt: theirRemote.chatSeenAt } : {}),
              ...(theirRemote.photoUrl ? { photoUrl: theirRemote.photoUrl } : {}),
            };
            changed = true;
          }

          if (changed) {
            const next = {
              ...cur,
              me: nextMe,
              them: nextThem,
              seenNudge: nextSeenNudge,
              seenPingAt: nextSeenPingAt,
            };
            sessionRef.current = next;
            store.set(next);
            setSession(next);
          }
        });
      } catch (err) {
        console.error('Firestore connection error:', err);
        setNetUp(false);
      }
    })();

    return () => {
      cancelled = true;
      setNetUp(false);
      clearInterval(beat);
      document.removeEventListener('visibilitychange', onVisible);
      if (unsub) unsub();
    };
  }, [sessionKey, showToast, spawnHearts]);

  useEffect(() => {
    if (!sessionKey || !authUser || authUser.isAnonymous) return;
    const cur = sessionRef.current;
    if (cur?.me?.photoUrl) {
      publishMyAvatar(cur.me.photoUrl);
      return;
    }
    let active = true;
    getMyProfilePhoto()
      .then((url) => {
        if (!active || !url) return;
        publishMyAvatar(url);
        const latest = sessionRef.current;
        if (!latest || latest.me?.photoUrl === url) return;
        const nextMe = { ...latest.me, photoUrl: url, rev: Date.now() };
        const next = { ...latest, me: nextMe };
        sessionRef.current = next;
        store.set(next);
        setSession(next);
        savePlayerRecord(latest.code, latest.role, nextMe).catch(() => {});
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sessionKey, authUser]);

  const partnerUid = session?.them?.uid || '';
  useEffect(() => {
    if (!sessionKey || !partnerUid || !authUser) return;
    const unsub = subscribeUserAvatar(partnerUid, (url) => {
      const cur = sessionRef.current;
      if (!cur || !cur.them || (cur.them.photoUrl || '') === (url || '')) return;
      const nextThem = { ...cur.them, photoUrl: url };
      const next = { ...cur, them: nextThem };
      sessionRef.current = next;
      store.set(next);
      setSession(next);
      saveUserRoomRef(
        cur.code,
        cur.role,
        cur.me?.name || '',
        nextThem.name || '',
        url || '',
        partnerUid,
      ).catch(() => {});
    });
    return () => unsub();
  }, [sessionKey, partnerUid, authUser]);

  const connectedOnline =
    netUp && Boolean(session?.them?.lastSeenAt) && now - session.them.lastSeenAt < 45000;

  return (
    <SessionContext.Provider
      value={{
        cryptoSupported: true,
        initialCode: initialBoot.initialCode,
        bootError: '',
        session,
        activeGame,
        now,
        netUp,
        isOnline: netUp,
        connectedOnline,
        authUser,
        refreshAuthUser,
        enterSession,
        leaveSession,
        openSharedGame,
        updateCursor,
        commit,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
