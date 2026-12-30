import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { blank, migrateRecord, newCode, other, validRecord } from './helpers';

export async function ensureSignedIn() {
  if (auth.currentUser) return auth.currentUser;
  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(
      auth,
      async (user) => {
        unsub();
        if (user) {
          resolve(user);
          return;
        }
        try {
          const cred = await signInAnonymously(auth);
          resolve(cred.user);
        } catch (err) {
          reject(err);
        }
      },
      (err) => {
        unsub();
        reject(err);
      },
    );
  });
}

export async function saveUserRoomRef(
  roomCode,
  role,
  myName = '',
  partnerName = '',
  partnerPhotoUrl = '',
  partnerUid = '',
) {
  const user = await ensureSignedIn();
  const now = Date.now();
  await setDoc(doc(db, 'users', user.uid), {
    roomCode,
    role,
    updatedAt: now,
  }, { merge: true });
  const entry = {
    roomCode,
    role,
    updatedAt: now,
  };
  if (myName) entry.myName = String(myName).slice(0, 20);
  if (partnerName) entry.partnerName = String(partnerName).slice(0, 20);
  if (partnerPhotoUrl) entry.partnerPhotoUrl = partnerPhotoUrl;
  if (partnerUid) entry.partnerUid = String(partnerUid).slice(0, 128);
  await setDoc(doc(db, 'users', user.uid, 'rooms', roomCode), entry, { merge: true });
}

export async function getUserRoomRef() {
  const user = await ensureSignedIn();
  const snap = await getDoc(doc(db, 'users', user.uid));
  return snap.exists() ? snap.data() : null;
}

export async function listUserRooms() {
  const user = await ensureSignedIn();
  const q = query(
    collection(db, 'users', user.uid, 'rooms'),
    orderBy('updatedAt', 'desc'),
  );
  const snap = await getDocs(q);
  const list = [];
  snap.forEach((d) => {
    list.push(d.data());
  });
  if (list.length === 0) {
    const legacy = await getUserRoomRef();
    if (legacy?.roomCode) list.push(legacy);
  }

  return Promise.all(
    list.map(async (entry) => {
      if (!entry?.roomCode) return entry;
      let role = entry.role || '';
      let partnerUid = entry.partnerUid === user.uid ? '' : entry.partnerUid || '';
      let partnerName = entry.partnerUid === user.uid ? '' : entry.partnerName || '';
      let partnerPhotoUrl = entry.partnerUid === user.uid ? '' : entry.partnerPhotoUrl || '';

      if (!partnerUid || !role || entry.partnerUid === user.uid) {
        try {
          const playersSnap = await getDocs(
            collection(db, 'rooms', entry.roomCode, 'players'),
          );
          const seats = {};
          playersSnap.forEach((d) => {
            if (d.id === 'a' || d.id === 'b') seats[d.id] = d.data();
          });
          const mySeat =
            seats.a?.uid === user.uid
              ? 'a'
              : seats.b?.uid === user.uid
                ? 'b'
                : role;
          if (mySeat) role = mySeat;
          const partnerSeat = mySeat ? other(mySeat) : '';
          const p = partnerSeat ? seats[partnerSeat] : null;
          if (p && p.uid !== user.uid) {
            if (p.uid) partnerUid = p.uid;
            if (p.name) partnerName = p.name;
            if (p.photoUrl) partnerPhotoUrl = p.photoUrl;
          }
        } catch {
          // Room may no longer exist or be inaccessible
        }
      }

      if (partnerUid && partnerUid !== user.uid) {
        const latestAvatar = await getUserAvatar(partnerUid);
        if (latestAvatar) partnerPhotoUrl = latestAvatar;
      }

      if (
        (role && role !== entry.role) ||
        (partnerUid && partnerUid !== entry.partnerUid) ||
        (partnerName && partnerName !== entry.partnerName) ||
        (partnerPhotoUrl && partnerPhotoUrl !== entry.partnerPhotoUrl) ||
        entry.partnerUid === user.uid
      ) {
        setDoc(
          doc(db, 'users', user.uid, 'rooms', entry.roomCode),
          {
            ...(role ? { role } : {}),
            ...(partnerUid ? { partnerUid } : { partnerUid: deleteField() }),
            ...(partnerName ? { partnerName } : { partnerName: deleteField() }),
            ...(partnerPhotoUrl ? { partnerPhotoUrl } : {}),
          },
          { merge: true },
        ).catch(() => {});
      }

      return {
        ...entry,
        ...(role ? { role } : {}),
        partnerUid,
        partnerName,
        ...(partnerPhotoUrl ? { partnerPhotoUrl } : {}),
      };
    }),
  );
}

export async function removeUserRoom(roomCode) {
  const user = await ensureSignedIn();
  await deleteDoc(doc(db, 'users', user.uid, 'rooms', roomCode));
}

export async function linkEmailAccount(email, password) {
  const user = await ensureSignedIn();
  if (!user.isAnonymous && user.email?.toLowerCase() === email.toLowerCase()) {
    return user;
  }
  const cred = EmailAuthProvider.credential(email, password);
  const res = await linkWithCredential(user, cred);
  return res.user;
}

export async function signUpOrLinkEmail(email, password) {
  const current = auth.currentUser;
  if (current && !current.isAnonymous) {
    if (current.email?.toLowerCase() === email.toLowerCase()) {
      return current;
    }
    await signOut(auth);
  }
  const user = auth.currentUser;
  if (user && user.isAnonymous) {
    const cred = EmailAuthProvider.credential(email, password);
    const res = await linkWithCredential(user, cred);
    return res.user;
  }
  const res = await createUserWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function signInEmailAccount(email, password) {
  const res = await signInWithEmailAndPassword(auth, email, password);
  return res.user;
}

export async function resetEmailPassword(email) {
  await sendPasswordResetEmail(auth, email);
}

export async function changeAccountPassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  if (!user || user.isAnonymous || !user.email) {
    throw new Error('Save an email account first before changing your password.');
  }
  const cred = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPassword);
}

export async function createRoom(code, name) {
  const user = await ensureSignedIn();
  const photoUrl = await getMyProfilePhoto().catch(() => '');
  const me = {
    ...blank(name),
    uid: user.uid,
    rev: Date.now(),
    ...(photoUrl ? { photoUrl } : {}),
  };

  await setDoc(doc(db, 'rooms', code), {
    code,
    memberUids: [user.uid],
    createdAt: Date.now(),
  });

  await setDoc(doc(db, 'rooms', code, 'players', 'a'), me);
  return { role: 'a', me, them: null };
}

export async function lookupRoom(code) {
  await ensureSignedIn();
  const roomSnap = await getDoc(doc(db, 'rooms', code));
  if (!roomSnap.exists()) return { exists: false, found: {} };

  const playersSnap = await getDocs(collection(db, 'rooms', code, 'players'));
  const found = {};
  playersSnap.forEach((d) => {
    const data = d.data();
    if ((d.id === 'a' || d.id === 'b') && validRecord(data)) {
      found[d.id] = migrateRecord(data);
    }
  });
  return { exists: true, room: roomSnap.data(), found };
}

export async function joinRoomSeat(code, role, name, existingRecord) {
  const user = await ensureSignedIn();
  const roomRef = doc(db, 'rooms', code);

  await updateDoc(roomRef, {
    memberUids: arrayUnion(user.uid),
  });

  const photoUrl = await getMyProfilePhoto().catch(() => '');
  const me = existingRecord
    ? { ...migrateRecord(existingRecord), uid: user.uid, ...(photoUrl ? { photoUrl } : {}) }
    : { ...blank(name), uid: user.uid, rev: Date.now(), ...(photoUrl ? { photoUrl } : {}) };

  await setDoc(doc(db, 'rooms', code, 'players', role), me);
  return me;
}

export async function savePlayerRecord(code, role, me) {
  const user = await ensureSignedIn();
  const payload = { ...me, uid: user.uid, lastSeenAt: Date.now() };
  await setDoc(doc(db, 'rooms', code, 'players', role), payload);
}

export async function touchPresence(code, role) {
  await ensureSignedIn();
  await updateDoc(doc(db, 'rooms', code, 'players', role), {
    lastSeenAt: Date.now(),
  });
}

export async function touchChatSeen(code, role) {
  await ensureSignedIn();
  await updateDoc(doc(db, 'rooms', code, 'players', role), {
    chatSeenAt: Date.now(),
  });
}

export function subscribeRoomMeta(code, onRoom) {
  return onSnapshot(doc(db, 'rooms', code), (snap) => {
    if (!snap.exists()) return;
    onRoom(snap.data());
  });
}

export async function setRoomActiveGame(code, gameId, byName) {
  await ensureSignedIn();
  const payload = {
    activeGame: gameId || '',
    activeGameAt: Date.now(),
  };
  if (byName) {
    payload.activeGameBy = String(byName).slice(0, 20);
  }
  await updateDoc(doc(db, 'rooms', code), payload);
}

export function subscribeRoomPlayers(code, onPlayers) {
  return onSnapshot(collection(db, 'rooms', code, 'players'), (snap) => {
    const players = {};
    snap.forEach((d) => {
      const data = d.data();
      if ((d.id === 'a' || d.id === 'b') && validRecord(data)) {
        players[d.id] = migrateRecord(data);
      }
    });
    onPlayers(players);
  });
}

export async function sendChatMessage(code, name, text, image = '', replyTo = null) {
  const user = await ensureSignedIn();
  const payload = {
    uid: user.uid,
    name,
    at: Date.now(),
  };
  if (text) payload.text = text;
  if (image) payload.image = image;
  if (replyTo && replyTo.id) {
    payload.replyTo = {
      id: String(replyTo.id).slice(0, 64),
      name: String(replyTo.name || 'Friend').slice(0, 20),
      text: String(replyTo.text || '').slice(0, 140),
    };
  }
  await addDoc(collection(db, 'rooms', code, 'messages'), payload);
}

export async function sendCallLogMessage(code, name, { type = 'audio', status = 'ended', duration = 0 }) {
  const user = await ensureSignedIn();
  await addDoc(collection(db, 'rooms', code, 'messages'), {
    uid: user.uid,
    name: (name || 'Partner').slice(0, 20),
    call: {
      type: type === 'video' ? 'video' : 'audio',
      status,
      duration: Math.max(0, Math.round(duration || 0)),
    },
    at: Date.now(),
  });
}

export async function reactToChatMessage(code, msgId, emoji, remove = false) {
  const user = await ensureSignedIn();
  await updateDoc(doc(db, 'rooms', code, 'messages', msgId), {
    [`reactions.${user.uid}`]: remove ? deleteField() : emoji,
  });
}

export async function deleteChatMessage(code, msgId) {
  await ensureSignedIn();
  await deleteDoc(doc(db, 'rooms', code, 'messages', msgId));
}

export function subscribeChatMessages(code, onMessages) {
  const q = query(
    collection(db, 'rooms', code, 'messages'),
    orderBy('at', 'desc'),
    limit(60),
  );
  return onSnapshot(q, (snap) => {
    const list = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...d.data() });
    });
    list.reverse();
    onMessages(list);
  });
}

export function subscribeLatestMessage(code, onLatest) {
  const q = query(
    collection(db, 'rooms', code, 'messages'),
    orderBy('at', 'desc'),
    limit(1),
  );
  return onSnapshot(q, (snap) => {
    if (snap.empty) {
      onLatest(null);
      return;
    }
    const d = snap.docs[0];
    onLatest({ id: d.id, ...d.data() });
  });
}

export async function findOrCreateMatch(myName) {
  const user = await ensureSignedIn();
  const safeName = (myName || 'Friend').trim().slice(0, 20) || 'Friend';
  const cutoff = Date.now() - 10 * 60 * 1000;

  const q = query(
    collection(db, 'matchmaking'),
    where('status', '==', 'waiting'),
    limit(15),
  );
  const snap = await getDocs(q);
  const candidates = [];
  snap.forEach((d) => {
    const data = d.data();
    if (d.id !== user.uid && data.uid !== user.uid && (data.createdAt || 0) >= cutoff) {
      candidates.push({ id: d.id, ...data });
    }
  });

  for (const cand of candidates) {
    try {
      const claimed = await runTransaction(db, async (tx) => {
        const ref = doc(db, 'matchmaking', cand.id);
        const cur = await tx.get(ref);
        if (!cur.exists() || cur.data().status !== 'waiting') return null;
        tx.update(ref, {
          status: 'matched',
          matchedByUid: user.uid,
          matchedByName: safeName,
        });
        return cur.data();
      });
      if (claimed) {
        const { exists, found } = await lookupRoom(claimed.roomCode);
        if (exists && !found.b) {
          const me = await joinRoomSeat(claimed.roomCode, 'b', safeName, null);
          const them = found.a ? migrateRecord(found.a) : null;
          return { matched: true, roomCode: claimed.roomCode, role: 'b', me, them };
        }
      }
    } catch {
      // Candidate was claimed concurrently; try next candidate
    }
  }

  const roomCode = newCode();
  const { role, me, them } = await createRoom(roomCode, safeName);
  await setDoc(doc(db, 'matchmaking', user.uid), {
    uid: user.uid,
    name: safeName,
    roomCode,
    status: 'waiting',
    createdAt: Date.now(),
  });
  return { matched: false, roomCode, role, me, them };
}

export function subscribeMatchTicket(onUpdate) {
  const user = auth.currentUser;
  if (!user) return () => {};
  return onSnapshot(doc(db, 'matchmaking', user.uid), (snap) => {
    if (snap.exists()) onUpdate(snap.data());
  });
}

export async function cancelMatchTicket() {
  const user = auth.currentUser;
  if (!user) return;
  await deleteDoc(doc(db, 'matchmaking', user.uid)).catch(() => {});
}

export function normalizeUsername(raw = '') {
  return String(raw).trim().replace(/^@+/, '').toLowerCase();
}

export function isValidUsernameFormat(username) {
  return /^[a-z0-9_]{3,20}$/.test(username);
}

export async function getMyUsername() {
  const user = await ensureSignedIn();
  const snap = await getDoc(doc(db, 'users', user.uid));
  return snap.exists() ? snap.data().username || '' : '';
}

export async function claimUsername(rawUsername, displayName) {
  const user = await ensureSignedIn();
  const cleanName = normalizeUsername(rawUsername);
  if (!isValidUsernameFormat(cleanName)) {
    throw new Error('Use 3–20 lowercase letters, numbers, or underscores.');
  }
  const safeDisplay = String(displayName || 'Friend').trim().slice(0, 20) || 'Friend';

  await runTransaction(db, async (tx) => {
    const userRef = doc(db, 'users', user.uid);
    const targetRef = doc(db, 'usernames', cleanName);
    const [userSnap, targetSnap] = await Promise.all([tx.get(userRef), tx.get(targetRef)]);

    if (targetSnap.exists() && targetSnap.data().uid !== user.uid) {
      throw new Error(`@${cleanName} is already taken.`);
    }

    const oldUsername = userSnap.exists() ? userSnap.data().username : '';
    const now = Date.now();
    if (oldUsername && oldUsername !== cleanName) {
      tx.delete(doc(db, 'usernames', oldUsername));
    }

    tx.set(targetRef, {
      uid: user.uid,
      username: cleanName,
      displayName: safeDisplay,
      updatedAt: now,
    });
    tx.set(
      userRef,
      {
        username: cleanName,
        updatedAt: now,
      },
      { merge: true },
    );
  });

  return cleanName;
}

export async function lookupUsername(rawUsername) {
  await ensureSignedIn();
  const cleanName = normalizeUsername(rawUsername);
  if (!isValidUsernameFormat(cleanName)) return null;
  const snap = await getDoc(doc(db, 'usernames', cleanName));
  return snap.exists() ? snap.data() : null;
}

export async function sendUserInvite(
  targetUid,
  roomCode,
  fromName,
  fromUsername = '',
  gameId = '',
  gameTitle = '',
) {
  const user = await ensureSignedIn();
  if (!targetUid || targetUid === user.uid) return;
  const safeName = String(fromName || 'Friend').trim().slice(0, 20) || 'Friend';
  const safeUser = normalizeUsername(fromUsername);
  await setDoc(doc(db, 'users', targetUid, 'invites', roomCode), {
    roomCode,
    fromUid: user.uid,
    fromName: safeName,
    fromUsername: isValidUsernameFormat(safeUser) ? safeUser : '',
    toUid: targetUid,
    ...(gameId ? { gameId: String(gameId).slice(0, 24) } : {}),
    ...(gameTitle ? { gameTitle: String(gameTitle).slice(0, 40) } : {}),
    createdAt: Date.now(),
  });
  notifyPushRelay({
    targetUid,
    title: gameTitle ? `Game invite: ${gameTitle}` : 'New connect request',
    body: `${safeName} ${gameTitle ? `invited you to play ${gameTitle}` : 'wants to connect'}`,
    data: { roomCode, gameId: gameId || '', type: 'invite' },
  });
}

export function subscribeIncomingInvites(onInvites) {
  const user = auth.currentUser;
  if (!user) return () => {};
  const q = query(
    collection(db, 'users', user.uid, 'invites'),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = [];
      snap.forEach((d) => list.push(d.data()));
      onInvites(list);
    },
    () => {},
  );
}

const avatarCache = new Map();

export async function publishMyAvatar(photoUrl) {
  const user = await ensureSignedIn();
  if (!user || user.isAnonymous) return;
  const safeUrl = typeof photoUrl === 'string' ? photoUrl : '';
  avatarCache.set(user.uid, safeUrl);
  await setDoc(doc(db, 'avatars', user.uid), {
    uid: user.uid,
    photoUrl: safeUrl,
    updatedAt: Date.now(),
  }).catch(() => {});
}

export async function getUserAvatar(uid) {
  if (!uid) return '';
  if (avatarCache.has(uid)) return avatarCache.get(uid);
  await ensureSignedIn();
  try {
    const snap = await getDoc(doc(db, 'avatars', uid));
    const url = snap.exists() ? snap.data().photoUrl || '' : '';
    avatarCache.set(uid, url);
    return url;
  } catch {
    return '';
  }
}

export function subscribeUserAvatar(uid, onPhoto) {
  if (!uid || !auth.currentUser) return () => {};
  return onSnapshot(
    doc(db, 'avatars', uid),
    (snap) => {
      const url = snap.exists() ? snap.data().photoUrl || '' : '';
      avatarCache.set(uid, url);
      onPhoto(url);
    },
    () => {},
  );
}

export async function getMyProfilePhoto() {
  const user = await ensureSignedIn();
  const snap = await getDoc(doc(db, 'users', user.uid));
  return snap.exists() ? snap.data().photoUrl || '' : '';
}

export async function saveProfilePhoto(photoUrl, roomCode = '', role = '') {
  const user = await ensureSignedIn();
  if (user.isAnonymous || !user.email) {
    throw new Error('Create an email & password account to upload a profile picture.');
  }
  const safeUrl = typeof photoUrl === 'string' ? photoUrl : '';
  if (safeUrl && (!safeUrl.startsWith('data:image/') || safeUrl.length > 180000)) {
    throw new Error('Image is too large. Please choose a smaller photo.');
  }
  const now = Date.now();
  await setDoc(
    doc(db, 'users', user.uid),
    {
      photoUrl: safeUrl,
      updatedAt: now,
    },
    { merge: true },
  );
  await setDoc(doc(db, 'avatars', user.uid), {
    uid: user.uid,
    photoUrl: safeUrl,
    updatedAt: now,
  });
  avatarCache.set(user.uid, safeUrl);
  if (roomCode && role) {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', role), {
      photoUrl: safeUrl,
      rev: now,
    }).catch(() => {});
  }
  return safeUrl;
}

export async function saveFcmToken(token) {
  const user = await ensureSignedIn();
  if (!token || typeof token !== 'string') return;
  await setDoc(
    doc(db, 'users', user.uid),
    {
      fcmToken: token.slice(0, 512),
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}

const PUSH_RELAY_URL =
  import.meta.env.VITE_PUSH_RELAY_URL || 'https://samemoon-push-relay.vercel.app/api/push';

export async function notifyPushRelay({ targetUid, title, body, data = {} }) {
  if (!PUSH_RELAY_URL || !targetUid) return;
  const user = auth.currentUser;
  if (!user || targetUid === user.uid) return;
  try {
    const idToken = await user.getIdToken();
    await fetch(PUSH_RELAY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ targetUid, title, body, data }),
    });
  } catch {
    // Non-fatal: in-app realtime listeners still deliver when online
  }
}

export async function dismissIncomingInvite(roomCode) {
  const user = auth.currentUser;
  if (!user || !roomCode) return;
  await deleteDoc(doc(db, 'users', user.uid, 'invites', roomCode)).catch(() => {});
}
