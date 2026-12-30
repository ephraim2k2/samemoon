import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  clean,
  createSession,
  formatLastSeen,
  migrateRecord,
  newCode,
  other,
  pretty,
} from './lib/helpers';
import {
  createRoom,
  dismissIncomingInvite,
  getUserRoomRef,
  joinRoomSeat,
  listUserRooms,
  lookupRoom,
  notifyPushRelay,
  resetEmailPassword,
  saveUserRoomRef,
  sendCallLogMessage,
  signInEmailAccount,
  signUpOrLinkEmail,
  subscribeIncomingInvites,
  subscribeLatestMessage,
} from './lib/firebaseSync';
import { initNativePush, syncSavedFcmToken } from './lib/nativePush';
import {
  hapticLight,
  hapticSuccess,
  registerNativeBackHandler,
  syncNativeStatusBar,
} from './lib/nativeApp';
import { sendTurnNotification } from './lib/notify';
import { auth } from './lib/firebase';
import { GAMES } from './games/registry';
import { useFeedback } from './context/FeedbackContext';
import { linkedCode, useSession } from './context/SessionContext';
import {
  answerCallSession,
  declineCall,
  startCallSession,
  subscribeIncomingCalls,
} from './lib/webrtcCall';
import { unlockRingtoneAudio } from './lib/ringtone';
import { CallOverlay } from './components/CallOverlay';
import { Avatar } from './components/Avatar';
import { FriendsScreen } from './components/FriendsScreen';
import { GameInviteModal } from './components/GameInviteModal';
import { HomeScreen } from './components/HomeScreen';
import { PickScreen } from './components/PickScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { SkyBar } from './components/SkyBar';
import { ChatBubbleIcon, HeartIcon, PadIcon, PeopleIcon } from './components/QuickIcons';

import ChatTab from './components/ChatTab';

const QUICK_PINGS = ['Missing you', "Can't sleep", 'Proud of you', 'Wish you were here'];

const PROMO_SLIDES = [
  {
    id: 'games',
    title: 'Play X & O, 2 Truths & more',
    desc: 'Open any game together in one tap.',
    cta: 'Open Games',
    target: 'allgames',
    icon: <PadIcon size={26} />,
  },
  {
    id: 'chat',
    title: 'Chat & share photos live',
    desc: 'React to messages and see when they are read.',
    cta: 'Open Chat',
    target: 'chat',
    icon: <ChatBubbleIcon size={26} />,
  },
  {
    id: 'friends',
    title: 'Play with friends or meet someone',
    desc: 'Switch spaces anytime or pair with someone new.',
    cta: 'Open Friends',
    target: 'friends',
    icon: <PeopleIcon size={26} />,
  },
];

const TAB_ICONS = {
  whot: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="3" width="12" height="16" rx="2.5" />
      <path d="M5 7v11a2.5 2.5 0 0 0 2.5 2.5H15" strokeOpacity="0.55" />
      <path d="M13 8.2l1.1 2.2 2.4.35-1.75 1.7.41 2.4L13 13.7l-2.16 1.15.41-2.4-1.75-1.7 2.4-.35L13 8.2z" fill="currentColor" stroke="none" />
    </svg>
  ),
  ttt: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 5l5 5M10 5l-5 5" />
      <circle cx="16.5" cy="16.5" r="3" />
      <path d="M12 3v18M3 12h18" strokeOpacity="0.45" />
    </svg>
  ),
  memory: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
    </svg>
  ),
  lies: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="14" height="14" rx="3" />
      <path d="M7 19h10a3 3 0 0 0 3-3V8" />
    </svg>
  ),
  dare: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </svg>
  ),
  chat: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  us: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7-4.5-9.5-9.5C.5 7.5 3.5 4 7 4c2 0 3.8 1 5 2.7C13.2 5 15 4 17 4c3.5 0 6.5 3.5 4.5 7.5C19 16.5 12 21 12 21z" />
    </svg>
  ),
};

export default function App() {
  const { showToast, spawnHearts } = useFeedback();
  const {
    cryptoSupported,
    initialCode,
    bootError,
    session,
    activeGame,
    authUser,
    now,
    netUp,
    connectedOnline,
    enterSession,
    leaveSession,
    openSharedGame,
    updateCursor,
    commit,
  } = useSession();

  const [screen, setScreen] = useState(() => (session ? 'game' : 'home'));
  const [nameInput, setNameInput] = useState('');
  const [codeInput, setCodeInput] = useState(() => (initialCode ? pretty(initialCode) : ''));
  const [homeErr, setHomeErr] = useState(bootError);
  const [joinBusy, setJoinBusy] = useState(false);
  const [pickData, setPickData] = useState(null);

  const [draft, setDraft] = useState({});
  const [view, setView] = useState('games');
  const [nudgeDisabled, setNudgeDisabled] = useState(false);
  const [leaveArmed, setLeaveArmed] = useState(false);
  const [msgBanner, setMsgBanner] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callSession, setCallSession] = useState(null);
  const callCtrlRef = useRef(null);
  const callMetaRef = useRef(null);
  const [promoTrack, setPromoTrack] = useState(1);
  const [promoAnimate, setPromoAnimate] = useState(true);

  const nudgeTimerRef = useRef(null);
  const promoTouchXRef = useRef(null);
  const leaveTimerRef = useRef(null);
  const msgBannerTimerRef = useRef(null);
  const seenMsgIdRef = useRef(undefined);
  const viewRef = useRef(view);
  viewRef.current = view;
  const activeGameRef = useRef(activeGame);
  activeGameRef.current = activeGame;
  const [challengeGame, setChallengeGame] = useState(null);
  const challengeGameRef = useRef(challengeGame);
  challengeGameRef.current = challengeGame;

  useEffect(() => {
    initNativePush();
    syncNativeStatusBar();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => syncNativeStatusBar();
    mq?.addEventListener?.('change', onChange);
    const unsubBack = registerNativeBackHandler(() => {
      if (challengeGameRef.current) {
        setChallengeGame(null);
        return true;
      }
      const ev = new CustomEvent('samemoon:back', { cancelable: true });
      if (!window.dispatchEvent(ev)) {
        return true;
      }
      if (activeGameRef.current?.id) {
        openSharedGame('');
        setView('allgames');
        return true;
      }
      if (viewRef.current !== 'games') {
        setView('games');
        return true;
      }
      return false;
    });
    return () => {
      mq?.removeEventListener?.('change', onChange);
      unsubBack();
    };
  }, [openSharedGame]);
  const linkBoxRef = useRef(null);
  const gameRef = useRef(null);
  const playRef = useRef(null);
  const [incomingInvites, setIncomingInvites] = useState([]);
  const [inviteAcceptBusy, setInviteAcceptBusy] = useState(false);
  const pendingInviteCount = incomingInvites.length;
  const latestInvite = incomingInvites[0] || null;

  useEffect(() => {
    if (!authUser?.uid) {
      setIncomingInvites([]);
      return;
    }
    initNativePush();
    syncSavedFcmToken();
    const unsub = subscribeIncomingInvites((list) => {
      setIncomingInvites(list);
    });
    return () => unsub();
  }, [authUser?.uid]);

  const handleAcceptGameInvite = async (inv) => {
    if (!inv || inviteAcceptBusy) return;
    setInviteAcceptBusy(true);
    try {
      if (inv.roomCode !== session?.code) {
        const { exists, found } = await lookupRoom(inv.roomCode);
        if (!exists) {
          await dismissIncomingInvite(inv.roomCode);
          showToast('That invite has expired.');
          return;
        }
        const myName = session?.me?.name || 'Friend';
        const mine = ['a', 'b'].find(
          (r) => found[r] && found[r].uid === auth.currentUser?.uid,
        );
        const targetRole = mine || (found.b ? 'a' : 'b');
        const existing = mine ? found[mine] : null;
        const me = existing
          ? migrateRecord(existing)
          : await joinRoomSeat(inv.roomCode, targetRole, myName, null);
        await saveUserRoomRef(
          inv.roomCode,
          targetRole,
          myName,
          inv.fromName,
          '',
          inv.fromUid || '',
        );
        enterSession(
          createSession(
            inv.roomCode,
            targetRole,
            me,
            found[other(targetRole)] ? migrateRecord(found[other(targetRole)]) : null,
          ),
        );
      }
      await dismissIncomingInvite(inv.roomCode);
      if (inv.gameId) {
        setView('allgames');
        openSharedGame(inv.gameId);
      } else {
        setView('games');
      }
      showToast(
        inv.gameTitle
          ? `Joined ${inv.fromName} in ${inv.gameTitle}!`
          : `Connected with ${inv.fromName}!`,
      );
    } catch (err) {
      console.error(err);
      showToast("Couldn't accept invite.");
    } finally {
      setInviteAcceptBusy(false);
    }
  };

  useEffect(() => {
    if (screen !== 'game' || !gameRef.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.gsap-game-in',
        { y: 14, scale: 0.985 },
        {
          y: 0,
          scale: 1,
          duration: 0.42,
          stagger: 0.05,
          ease: 'power3.out',
          clearProps: 'transform',
        },
      );
    }, gameRef);
    return () => ctx.revert();
  }, [screen]);

  useEffect(() => {
    if (screen !== 'game' || !playRef.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        playRef.current,
        { y: 14, opacity: 0.35, scale: 0.99 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.38,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        },
      );
      gsap.fromTo(
        '.hub-card, .friend-row',
        { y: 14, scale: 0.97 },
        {
          y: 0,
          scale: 1,
          duration: 0.4,
          stagger: 0.045,
          ease: 'power3.out',
          clearProps: 'transform',
        },
      );
      gsap.to('.promo-art', {
        y: -5,
        rotation: 1.5,
        duration: 2.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, playRef);
    return () => ctx.revert();
  }, [screen, activeGame?.id, view]);

  useEffect(() => {
    const onHashChange = () => {
      const code = linkedCode();
      if (code && (!session || session.code !== code)) {
        leaveSession();
        setCodeInput(pretty(code));
        setScreen('home');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [session, leaveSession]);

  useEffect(() => {
    if (view === 'chat') {
      setUnreadCount(0);
      setMsgBanner(null);
    }
  }, [view]);

  const promoSlides = [
    PROMO_SLIDES[PROMO_SLIDES.length - 1],
    ...PROMO_SLIDES,
    PROMO_SLIDES[0],
  ];
  const logicalPromoIdx =
    promoTrack === 0
      ? PROMO_SLIDES.length - 1
      : promoTrack === promoSlides.length - 1
        ? 0
        : promoTrack - 1;

  const maxPromoTrack = promoSlides.length - 1;

  const stepPromo = (delta) => {
    setPromoAnimate(true);
    setPromoTrack((t) => {
      const next = t + delta;
      if (next > maxPromoTrack) return 1;
      if (next < 0) return PROMO_SLIDES.length;
      return next;
    });
  };

  useEffect(() => {
    if (screen !== 'game' || view !== 'games' || activeGame?.id) return undefined;
    const id = setInterval(() => {
      if (document.hidden) return;
      setPromoAnimate(true);
      setPromoTrack((t) => (t >= maxPromoTrack ? 1 : t + 1));
    }, 4200);
    return () => clearInterval(id);
  }, [screen, view, activeGame?.id, maxPromoTrack]);

  useEffect(() => {
    if (promoTrack !== 0 && promoTrack !== maxPromoTrack) return undefined;
    const id = setTimeout(() => {
      setPromoAnimate(false);
      setPromoTrack(promoTrack === 0 ? PROMO_SLIDES.length : 1);
    }, 600);
    return () => clearTimeout(id);
  }, [promoTrack, maxPromoTrack]);

  useEffect(() => {
    if (screen !== 'game' || !session?.code) {
      seenMsgIdRef.current = undefined;
      return undefined;
    }
    seenMsgIdRef.current = undefined;
    const myUid = auth.currentUser?.uid || session.me.uid;
    const unsub = subscribeLatestMessage(session.code, (latest) => {
      if (!latest) {
        if (seenMsgIdRef.current === undefined) seenMsgIdRef.current = null;
        return;
      }
      if (seenMsgIdRef.current === undefined) {
        seenMsgIdRef.current = latest.id;
        return;
      }
      if (latest.id === seenMsgIdRef.current) return;
      seenMsgIdRef.current = latest.id;
      if (latest.uid === myUid) return;

      const preview = latest.text || (latest.image ? 'Sent a photo' : 'New message');
      const sender = latest.name || session.them?.name || 'Partner';
      if (viewRef.current !== 'chat') {
        setUnreadCount((c) => c + 1);
        setMsgBanner({ id: latest.id, name: sender, text: preview });
        clearTimeout(msgBannerTimerRef.current);
        msgBannerTimerRef.current = setTimeout(() => setMsgBanner(null), 5000);
      }
      if (document.hidden) {
        sendTurnNotification(sender, preview);
      }
    });
    return () => {
      unsub();
      clearTimeout(msgBannerTimerRef.current);
    };
  }, [screen, session?.code, session?.me?.uid, session?.them?.name]);

  useEffect(() => {
    if (screen !== 'game' || !session?.code) {
      setIncomingCall(null);
      return undefined;
    }
    const myUid = auth.currentUser?.uid || session.me.uid;
    const unlock = () => unlockRingtoneAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    let cancelled = false;
    const unsubs = [];

    const attachRoom = (code) => {
      if (!code) return;
      const unsub = subscribeIncomingCalls(code, myUid, (call) => {
        if (cancelled) return;
        if (call) {
          setIncomingCall({ ...call, roomCode: code });
          sendTurnNotification(
            `${call.callerName || 'Partner'} is calling…`,
            call.type === 'video' ? 'Incoming video call on Same Moon' : 'Incoming voice call on Same Moon',
          );
        } else {
          setIncomingCall((prev) => (prev && prev.roomCode === code ? null : prev));
        }
      });
      unsubs.push(unsub);
    };

    attachRoom(session.code);
    listUserRooms()
      .then((list) => {
        if (cancelled) return;
        const seen = new Set([session.code]);
        for (const entry of list) {
          if (entry?.roomCode && !seen.has(entry.roomCode)) {
            seen.add(entry.roomCode);
            attachRoom(entry.roomCode);
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
      window.removeEventListener('pointerdown', unlock);
    };
  }, [screen, session?.code, session?.me?.uid]);

  useEffect(() => () => {
    callCtrlRef.current?.hangup?.().catch(() => {});
  }, []);

  const handleJoinSubmit = async (e, creds) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const cleanedCode = clean(codeInput);
    const email = creds?.email?.trim() || '';
    const password = creds?.password || '';
    setHomeErr('');
    if (!trimmedName) {
      setHomeErr('Add your name first.');
      return;
    }
    if ((email && password.length < 6) || (!email && password)) {
      setHomeErr('To save an account, enter both an email and a 6+ character password.');
      return;
    }

    const ensureAccountIfProvided = async () => {
      if (!email || !password) return true;
      try {
        await signUpOrLinkEmail(email, password);
        return true;
      } catch (err) {
        console.error(err);
        if (err?.code === 'auth/email-already-in-use') {
          setHomeErr('That email already has an account — tap Sign In on the home screen.');
        } else if (err?.code === 'auth/invalid-email') {
          setHomeErr('Enter a valid email address.');
        } else {
          setHomeErr(err?.message || 'Could not create your account. Try again.');
        }
        return false;
      }
    };

    if (!cleanedCode) {
      setJoinBusy(true);
      try {
        if (!(await ensureAccountIfProvided())) return;
        const code = newCode();
        const { role, me, them } = await createRoom(code, trimmedName);
        enterSession(createSession(code, role, me, them));
        setDraft({});
        setScreen('game');
      } catch (err) {
        console.error(err);
        setHomeErr("Couldn't create the room. Check your connection and try again.");
      } finally {
        setJoinBusy(false);
      }
      return;
    }
    if (cleanedCode.length !== 10) {
      setHomeErr('The code has 10 letters and numbers. Check it and try again.');
      return;
    }

    setJoinBusy(true);
    try {
      if (!(await ensureAccountIfProvided())) return;
      const { exists, found } = await lookupRoom(cleanedCode);
      if (!exists) {
        setHomeErr('No game found with that code. Check it and try again.');
        return;
      }

      const resume = async (r) => {
        const me = await joinRoomSeat(cleanedCode, r, trimmedName, found[r]);
        enterSession(
          createSession(
            cleanedCode,
            r,
            me,
            found[other(r)] ? migrateRecord(found[other(r)]) : null,
          ),
        );
        setDraft({});
        setScreen('game');
      };

      const fresh = async (r) => {
        const me = await joinRoomSeat(cleanedCode, r, trimmedName, null);
        enterSession(
          createSession(
            cleanedCode,
            r,
            me,
            found[other(r)] ? migrateRecord(found[other(r)]) : null,
          ),
        );
        setDraft({});
        setScreen('game');
      };

      const mine = ['a', 'b'].find(
        (r) => found[r] && found[r].name.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (mine) {
        await resume(mine);
        return;
      }
      if (found.a && found.b) {
        setPickData({ code: cleanedCode, found, name: trimmedName });
        setScreen('pick');
        return;
      }
      await fresh(found.b ? 'a' : 'b');
    } catch (err) {
      console.error(err);
      setHomeErr("Couldn't connect. Check your internet and try again.");
    } finally {
      setJoinBusy(false);
    }
  };

  const handleEmailSignIn = async (email, password) => {
    setHomeErr('');
    setJoinBusy(true);
    try {
      await signInEmailAccount(email, password);
      const rooms = await listUserRooms();
      const ref = rooms[0] || (await getUserRoomRef());
      if (!ref?.roomCode) {
        setHomeErr('Signed in, but no saved room was found for this account.');
        return;
      }
      const { exists, found } = await lookupRoom(ref.roomCode);
      if (!exists || !found[ref.role]) {
        setHomeErr('Could not find your saved room.');
        return;
      }
      enterSession(
        createSession(
          ref.roomCode,
          ref.role,
          migrateRecord(found[ref.role]),
          found[other(ref.role)] ? migrateRecord(found[other(ref.role)]) : null,
        ),
      );
      setDraft({});
      setView(rooms.length > 1 ? 'friends' : 'games');
      setScreen('game');
    } catch (err) {
      console.error(err);
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setHomeErr(
          'Incorrect email or password. If you haven’t created an account yet, use Get Started first.',
        );
      } else if (code === 'auth/too-many-requests') {
        setHomeErr('Too many attempts. Wait a moment or tap Forgot password.');
      } else if (code === 'auth/operation-not-allowed') {
        setHomeErr('Email/Password sign-in is not enabled in Firebase Auth yet.');
      } else if (code === 'auth/network-request-failed') {
        setHomeErr('Network error. Check your connection and try again.');
      } else {
        setHomeErr(err?.message || 'Could not sign in. Try again.');
      }
    } finally {
      setJoinBusy(false);
    }
  };

  const handleResetPassword = async (email) => {
    setHomeErr('');
    if (!email) {
      setHomeErr('Enter your email above first, then tap Forgot password.');
      return;
    }
    setJoinBusy(true);
    try {
      await resetEmailPassword(email);
      showToast('Password reset email sent');
    } catch (err) {
      console.error(err);
      if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-email') {
        setHomeErr('No account found for that email.');
      } else {
        setHomeErr(err?.message || 'Could not send reset email.');
      }
    } finally {
      setJoinBusy(false);
    }
  };

  const handleSetMeetDate = (dateStr) => {
    commit((cur) => ({
      ...cur,
      me: {
        ...cur.me,
        nextMeetDate: dateStr,
        nextMeetAt: Date.now(),
      },
    }));
    showToast('Next visit date updated');
  };

  const inviteLink = session
    ? window.location.href.split('#')[0] + '#' + pretty(session.code)
    : '';

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Same Moon',
          text: 'Join me on Same Moon:',
          url: inviteLink,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
      showToast('Link copied. Send it to your partner.');
    } catch {
      linkBoxRef.current?.select();
      showToast('Select the link below and copy it.');
    }
  };

  const handleNudge = () => {
    hapticSuccess();
    commit((cur) => ({
      ...cur,
      me: {
        ...cur.me,
        nudge: Date.now(),
        heartsTotal: (cur.me.heartsTotal || 0) + 1,
      },
    }));
    setNudgeDisabled(true);
    clearTimeout(nudgeTimerRef.current);
    nudgeTimerRef.current = setTimeout(() => setNudgeDisabled(false), 4000);
  };

  const handleLeave = () => {
    if (!leaveArmed) {
      setLeaveArmed(true);
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = setTimeout(() => setLeaveArmed(false), 8000);
      return;
    }
    clearTimeout(leaveTimerRef.current);
    setLeaveArmed(false);
    callCtrlRef.current?.hangup?.().catch(() => {});
    callCtrlRef.current = null;
    setCallSession(null);
    setView('games');
    leaveSession();
    setCodeInput('');
    setScreen('home');
  };

  const handleStartCall = async (
    type = 'audio',
    targetCode = session?.code,
    partnerName = session?.them?.name,
    targetUid = '',
  ) => {
    if (!targetCode || callCtrlRef.current) return;
    callMetaRef.current = { code: targetCode, type, connectedAt: 0 };
    const pushUid = targetUid || (targetCode === session?.code ? session?.them?.uid : '');
    if (pushUid) {
      notifyPushRelay({
        targetUid: pushUid,
        title: type === 'video' ? 'Incoming video call' : 'Incoming voice call',
        body: `${session.me.name} is calling you`,
        data: { roomCode: targetCode, type: 'call', callType: type },
      });
    }
    try {
      const ctrl = await startCallSession({
        roomCode: targetCode,
        myName: session.me.name,
        type,
        onLocalStream: (localStream) =>
          setCallSession((prev) => ({
            ...(prev || {}),
            type,
            partnerName: partnerName || 'Partner',
            partnerUid: pushUid,
            partnerPhotoUrl: targetCode === session?.code ? session?.them?.photoUrl || '' : '',
            localStream,
          })),
        onRemoteStream: (remoteStream) =>
          setCallSession((prev) => ({ ...(prev || {}), remoteStream })),
        onState: (state) => {
          if (state === 'connected' && callMetaRef.current && !callMetaRef.current.connectedAt) {
            callMetaRef.current.connectedAt = Date.now();
          }
          setCallSession((prev) => ({ ...(prev || {}), state }));
        },
        onEnded: () => {
          callCtrlRef.current = null;
          callMetaRef.current = null;
          setCallSession(null);
        },
      });
      callCtrlRef.current = ctrl;
      setCallSession((prev) => ({
        ...(prev || {}),
        callId: ctrl.callId,
        type,
        partnerName: partnerName || 'Partner',
        partnerUid: pushUid,
        partnerPhotoUrl: targetCode === session?.code ? session?.them?.photoUrl || '' : '',
        state: 'ringing',
      }));
    } catch (err) {
      callMetaRef.current = null;
      console.error(err);
      showToast(err?.name === 'NotAllowedError' ? 'Allow microphone/camera access to call.' : "Couldn't start call.");
    }
  };

  const handleAcceptCall = async () => {
    if (!incomingCall || callCtrlRef.current) return;
    const call = incomingCall;
    const callCode = call.roomCode || session?.code;
    if (!callCode) return;
    setIncomingCall(null);
    callMetaRef.current = { code: callCode, type: call.type, connectedAt: Date.now() };
    try {
      const ctrl = await answerCallSession({
        roomCode: callCode,
        callId: call.id,
        type: call.type,
        onLocalStream: (localStream) =>
          setCallSession((prev) => ({
            ...(prev || {}),
            callId: call.id,
            type: call.type,
            partnerName: call.callerName || 'Partner',
            partnerUid: call.callerUid || '',
            localStream,
          })),
        onRemoteStream: (remoteStream) =>
          setCallSession((prev) => ({ ...(prev || {}), remoteStream })),
        onState: (state) => {
          if (state === 'connected' && callMetaRef.current && !callMetaRef.current.connectedAt) {
            callMetaRef.current.connectedAt = Date.now();
          }
          setCallSession((prev) => ({ ...(prev || {}), state }));
        },
        onEnded: () => {
          callCtrlRef.current = null;
          callMetaRef.current = null;
          setCallSession(null);
        },
      });
      callCtrlRef.current = ctrl;
    } catch (err) {
      callMetaRef.current = null;
      console.error(err);
      showToast(err?.name === 'NotAllowedError' ? 'Allow microphone/camera access to answer.' : "Couldn't connect call.");
    }
  };

  const handleDeclineCall = async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    const callCode = call.roomCode || session?.code;
    if (!callCode) return;
    setIncomingCall(null);
    await declineCall(callCode, call.id);
    sendCallLogMessage(callCode, session.me.name, {
      type: call.type,
      status: 'declined',
      duration: 0,
    }).catch(() => {});
  };

  const handleHangupCall = async () => {
    const ctrl = callCtrlRef.current;
    const meta = callMetaRef.current;
    callCtrlRef.current = null;
    callMetaRef.current = null;
    setCallSession(null);
    if (ctrl) await ctrl.hangup();
    if (meta?.code) {
      const connected = meta.connectedAt > 0;
      const duration = connected ? Math.round((Date.now() - meta.connectedAt) / 1000) : 0;
      sendCallLogMessage(meta.code, session.me.name, {
        type: meta.type,
        status: connected ? 'ended' : 'missed',
        duration,
      }).catch(() => {});
    }
  };

  const openGameDirectly = (game) => {
    openSharedGame(game.id);
    if (!session || !game.getNextWaitingIndex) return;
    const nextIdx = game.getNextWaitingIndex(session);
    if (nextIdx >= 0) {
      updateCursor(game.id, nextIdx);
      setDraft({});
    }
  };

  const handleOpenGame = (game) => {
    if (!session?.them && game.id !== 'us') {
      setChallengeGame(game);
      return;
    }
    openGameDirectly(game);
  };

  const selectedGame = activeGame?.id ? GAMES.find((g) => g.id === activeGame.id) || null : null;
  const SelectedComponent = selectedGame?.Component || null;

  const statusText = !session
    ? ''
    : !netUp
      ? 'Connecting…'
      : session.them
        ? connectedOnline
          ? `${session.them.name} is online now`
          : `${session.them.name} · ${formatLastSeen(session.them.lastSeenAt, now)}`
        : 'Waiting for partner…';

  const totalHearts =
    (session?.me?.heartsTotal || 0) + (session?.them?.heartsTotal || 0);
  const streak = Math.max(session?.me?.streakDays || 0, session?.them?.streakDays || 0);

  return (
    <main>
      {screen === 'home' && (
        <HomeScreen
          name={nameInput}
          setName={setNameInput}
          code={codeInput}
          setCode={setCodeInput}
          error={homeErr}
          busy={joinBusy}
          cryptoSupported={cryptoSupported}
          onSubmit={handleJoinSubmit}
          onEmailSignIn={handleEmailSignIn}
          onResetPassword={handleResetPassword}
        />
      )}

      {screen === 'pick' && pickData && (
        <PickScreen
          found={pickData.found}
          onPick={async (r) => {
            try {
              const me = await joinRoomSeat(
                pickData.code,
                r,
                pickData.name,
                pickData.found[r],
              );
              enterSession(
                createSession(
                  pickData.code,
                  r,
                  me,
                  migrateRecord(pickData.found[other(r)]),
                ),
              );
              setDraft({});
              setScreen('game');
            } catch (err) {
              console.error(err);
              showToast("Couldn't resume that seat.");
            }
          }}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'game' && session && (
        <section id="game" ref={gameRef} className="stack">
          <CallOverlay
            incomingCall={incomingCall}
            callSession={callSession}
            onAccept={handleAcceptCall}
            onDecline={handleDeclineCall}
            onHangup={handleHangupCall}
            onToggleMute={() => callCtrlRef.current?.toggleMute?.() ?? false}
            onToggleCamera={() => callCtrlRef.current?.toggleCamera?.() ?? false}
            onFlipCamera={() => callCtrlRef.current?.flipCamera?.()}
          />

          <GameInviteModal
            game={challengeGame}
            onClose={() => setChallengeGame(null)}
            onStarted={(g) => {
              setChallengeGame(null);
              openGameDirectly(g);
            }}
          />

          {latestInvite && (
            <div className="msg-banner" role="status" aria-live="polite">
              <Avatar
                name={latestInvite.fromName || '?'}
                uid={latestInvite.fromUid || ''}
                className="banner-avatar msg-banner-av"
              />
              <div className="msg-banner-copy">
                <strong>{latestInvite.fromName}</strong>
                <span>
                  {latestInvite.gameTitle
                    ? `Invited you to play ${latestInvite.gameTitle}`
                    : 'Wants to connect with you'}
                </span>
              </div>
              <button
                type="button"
                className="banner-pill-btn"
                disabled={inviteAcceptBusy}
                onClick={() => handleAcceptGameInvite(latestInvite)}
              >
                {inviteAcceptBusy ? '…' : latestInvite.gameTitle ? 'Play' : 'Accept'}
              </button>
              <button
                type="button"
                className="msg-banner-close"
                onClick={() => dismissIncomingInvite(latestInvite.roomCode)}
                aria-label="Decline invite"
              >
                ×
              </button>
            </div>
          )}

          {msgBanner && (
            <div className="msg-banner" role="status" aria-live="polite">
              <span className="banner-avatar msg-banner-av" aria-hidden="true">
                {msgBanner.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="msg-banner-copy">
                <strong>{msgBanner.name}</strong>
                <span>{msgBanner.text}</span>
              </div>
              <button
                type="button"
                className="banner-pill-btn"
                onClick={() => {
                  setMsgBanner(null);
                  setView('chat');
                }}
              >
                Reply
              </button>
              <button
                type="button"
                className="msg-banner-close"
                onClick={() => setMsgBanner(null)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          )}

          {view !== 'chat' && (
          <header className="purple-top-banner gsap-game-in">
            <div className="banner-row">
              <div className="banner-user">
                <Avatar
                  name={session.me.name}
                  photoUrl={session.me.photoUrl}
                  className="banner-avatar"
                />
                <div className="header-copy">
                  <div className="banner-hello">Hello {session.me.name} <span aria-hidden="true">👋</span></div>
                  <div className="banner-title">
                    {(() => {
                      const h = new Date(now).getHours();
                      return h < 12 ? 'Good Morning' : h < 18 ? 'Good Afternoon' : 'Good Evening';
                    })()}
                  </div>
                  <div className="banner-subline">Same Moon, Always Connected ❤️</div>
                </div>
              </div>
              <div className="banner-actions">
                <button
                  type="button"
                  className="circle-btn soft"
                  onClick={handleNudge}
                  disabled={nudgeDisabled}
                  aria-label="Send a heart"
                  title="Send a heart"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 21s-7-4.5-9.5-9.5C.5 7.5 3.5 4 7 4c2 0 3.8 1 5 2.7C13.2 5 15 4 17 4c3.5 0 6.5 3.5 4.5 7.5C19 16.5 12 21 12 21z" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="circle-btn soft"
                  onClick={() => setView((v) => (v === 'chat' ? 'games' : 'chat'))}
                  aria-pressed={view === 'chat'}
                  aria-label={unreadCount > 0 ? `Chat, ${unreadCount} unread` : 'Chat'}
                  title="Chat"
                >
                  {TAB_ICONS.chat}
                  {unreadCount > 0 && (
                    <span className="circle-badge" aria-hidden="true">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {view === 'games' && !selectedGame && (
              <div className="banner-status-pill" role="status">
                <span className="banner-status-left">
                  <span className="status-pill-icon" aria-hidden="true">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                    </svg>
                  </span>
                  <span>{statusText}</span>
                </span>
                {!session.them && (
                  <button type="button" className="banner-pill-btn" onClick={() => setView('friends')}>
                    Connect
                  </button>
                )}
              </div>
            )}
          </header>
          )}

          {view === 'games' && !selectedGame && (
            <>
              <SkyBar
                me={session.me}
                them={session.them}
                now={new Date(now)}
                connectedOnline={connectedOnline}
                onSetMeetDate={handleSetMeetDate}
              />

              <div className="section-row-head">
                <h2 className="qa-heading">
                  <span className="qa-bolt" aria-hidden="true">⚡</span>
                  <span>Quick Actions</span>
                </h2>
                <button
                  type="button"
                  className="section-more-btn"
                  onClick={() => setView('allgames')}
                >
                  See all →
                </button>
              </div>

              <div className="qa-grid gsap-game-in">
                <button
                  type="button"
                  className="qa-card pink"
                  onClick={handleNudge}
                  disabled={nudgeDisabled}
                >
                  <span className="qa-icon"><HeartIcon size={32} /></span>
                  <span className="qa-label">Send Heart</span>
                </button>
                <button
                  type="button"
                  className="qa-card purple"
                  onClick={() => {
                    setView('allgames');
                    if (selectedGame) openSharedGame('');
                  }}
                >
                  <span className="qa-icon"><PadIcon size={32} /></span>
                  <span className="qa-label">Games</span>
                </button>
                <button
                  type="button"
                  className="qa-card blue"
                  onClick={() => {
                hapticLight();
                setView('chat');
              }}
                >
                  <span className="qa-icon"><ChatBubbleIcon size={32} /></span>
                  <span className="qa-label">Chat</span>
                </button>
                <button
                  type="button"
                  className="qa-card peach"
                  onClick={() => {
                hapticLight();
                setView('friends');
              }}
                >
                  <span className="qa-icon"><PeopleIcon size={32} /></span>
                  <span className="qa-label">Friends</span>
                </button>
              </div>
            </>
          )}

          <div id="play" ref={playRef} className="stack" aria-live="polite">
            {view === 'friends' ? (
              <FriendsScreen onBack={() => setView('games')} />
            ) : view === 'profile' ? (
              <ProfileScreen
                onBack={() => setView('games')}
                onLeave={handleLeave}
                leaveArmed={leaveArmed}
              />
            ) : view === 'chat' ? (
              <ChatTab
                onBack={() => setView('games')}
                onOpenFriends={() => setView('friends')}
                onStartCall={(type, code, name, uid) => handleStartCall(type, code, name, uid)}
                callActive={Boolean(callSession)}
              />
            ) : view === 'games' && !selectedGame ? (
              <div
                className="offer-card promo-card"
                onTouchStart={(e) => {
                  promoTouchXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = promoTouchXRef.current;
                  const endX = e.changedTouches[0]?.clientX ?? null;
                  if (startX !== null && endX !== null) {
                    const diff = startX - endX;
                    if (Math.abs(diff) > 36) {
                      stepPromo(diff > 0 ? 1 : -1);
                    }
                  }
                  promoTouchXRef.current = null;
                }}
              >
                <div className="promo-viewport">
                  <div
                    className="promo-track"
                    style={{
                      transform: `translate3d(-${promoTrack * 100}%, 0, 0)`,
                      transition: promoAnimate
                        ? 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)'
                        : 'none',
                    }}
                    onTransitionEnd={() => {
                      if (promoTrack === 0) {
                        setPromoAnimate(false);
                        setPromoTrack(PROMO_SLIDES.length);
                      } else if (promoTrack === promoSlides.length - 1) {
                        setPromoAnimate(false);
                        setPromoTrack(1);
                      }
                    }}
                  >
                    {promoSlides.map((slide, idx) => (
                      <div key={`${slide.id}-${idx}`} className="promo-slide">
                        <div className="offer-copy">
                          <div className="promo-title-row">
                            <span className="promo-pad" aria-hidden="true">{slide.icon}</span>
                            <h3>{slide.title}</h3>
                          </div>
                          <p>{slide.desc}</p>
                          <button
                            type="button"
                            className="offer-btn promo-btn"
                            onClick={() => {
                              setView(slide.target);
                              if (slide.target === 'allgames' && selectedGame) openSharedGame('');
                            }}
                          >
                            <span aria-hidden="true">▶</span>
                            <span>{slide.cta}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <img
                  className="promo-art"
                  src="/games-promo.webp"
                  alt="3D X and O game board"
                />
                <div className="promo-dots" role="tablist" aria-label="Featured slides">
                  {PROMO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={logicalPromoIdx === idx}
                      aria-label={`Show ${s.cta}`}
                      className={'promo-dot-btn' + (logicalPromoIdx === idx ? ' on' : '')}
                      onClick={() => {
                        setPromoAnimate(true);
                        setPromoTrack(idx + 1);
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : !selectedGame ? (
              <div className="hub-wrap">
                <div className="hub-header">
                  <h2 className="hub-title">Games</h2>
                </div>
                <div className="hub-grid">
                  {GAMES.map((game) => {
                    const count = game.getBadgeCount(session);
                    return (
                      <div
                        key={game.id}
                        role="button"
                        tabIndex={0}
                        className={`hub-card hub-card--${game.id}`}
                        onClick={() => handleOpenGame(game)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenGame(game);
                          }
                        }}
                      >
                        <div className="hub-card-top">
                          <span className="hub-icon">{TAB_ICONS[game.id]}</span>
                          <div className="hub-card-actions">
                            {count > 0 && <span className="hub-dot" aria-label={`${count} waiting`} />}
                            <button
                              type="button"
                              className="hub-challenge-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setChallengeGame(game);
                              }}
                            >
                              Challenge
                            </button>
                          </div>
                        </div>
                        <div className="hub-card-body">
                          <span className="hub-card-title">{game.label}</span>
                          <span className="hub-card-desc">{game.description}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="active-game-bar">
                  <button
                    type="button"
                    className="back-btn"
                    onClick={() => {
                      setView('allgames');
                      openSharedGame('');
                    }}
                  >
                    ← All games
                  </button>
                  <div className="active-game-meta">
                    {TAB_ICONS[selectedGame.id]}
                    <span>{selectedGame.label}</span>
                  </div>
                </div>
                <Suspense fallback={<div className="card dim">Loading…</div>}>
                  <SelectedComponent draft={draft} setDraft={setDraft} />
                </Suspense>
              </>
            )}
          </div>

          <nav className="app-bottom-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={view === 'games' && !selectedGame ? 'active' : ''}
              aria-current={view === 'games' && !selectedGame ? 'page' : undefined}
              onClick={() => {
                hapticLight();
                setView('games');
                if (selectedGame) openSharedGame('');
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill={view === 'games' && !selectedGame ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
              </svg>
              <span>Home</span>
            </button>

            <button
              type="button"
              className={view === 'allgames' || (view === 'games' && selectedGame) ? 'active' : ''}
              aria-current={view === 'allgames' ? 'page' : undefined}
              onClick={() => {
                hapticLight();
                setView('allgames');
                if (selectedGame) openSharedGame('');
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill={view === 'allgames' || (view === 'games' && selectedGame) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 7h10c2.8 0 4 2.2 4.6 5.4l.7 3.6c.4 2.2-.9 3.8-2.800 3.800-1.300 0-2-.6-2.800-1.700-.6-.9-1.100-1.300-2.200-1.300H10.500c-1.100 0-1.600.4-2.200 1.300-.8 1.100-1.500 1.700-2.800 1.700-1.900 0-3.200-1.600-2.800-3.800l.7-3.600C3 9.200 4.200 7 7 7z" />
                <path d="M8 10.500v3M6.500 12h3" stroke={view === 'allgames' || (view === 'games' && selectedGame) ? '#efe9fd' : 'currentColor'} />
              </svg>
              <span>Games</span>
            </button>

            <button
              type="button"
              className={view === 'chat' ? 'active' : ''}
              aria-current={view === 'chat' ? 'page' : undefined}
              onClick={() => {
                hapticLight();
                setView('chat');
              }}
            >
              <span className="nav-icon-wrap">
                {TAB_ICONS.chat}
                {unreadCount > 0 && <span className="nav-unread-dot" aria-hidden="true" />}
              </span>
              <span>Chat</span>
            </button>

            <button
              type="button"
              className={view === 'friends' ? 'active' : ''}
              aria-current={view === 'friends' ? 'page' : undefined}
              onClick={() => {
                hapticLight();
                setView('friends');
              }}
            >
              <span className="nav-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                {pendingInviteCount > 0 && <span className="nav-unread-dot" aria-hidden="true" />}
              </span>
              <span>Friends</span>
            </button>

            <button
              type="button"
              className={view === 'profile' ? 'active' : ''}
              aria-current={view === 'profile' ? 'page' : undefined}
              onClick={() => {
                hapticLight();
                setView('profile');
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M5 20a7 7 0 0 1 14 0" />
              </svg>
              <span>Profile</span>
            </button>
          </nav>
        </section>
      )}
    </main>
  );
}
