import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { ensureSignedIn } from './firebaseSync';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.relay.metered.ca:80' },
    {
      urls: 'turn:global.relay.metered.ca:80',
      username: '9c887c722d16b17f6e222c07',
      credential: 'cEgxmCoUP1zrLKTq',
    },
    {
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username: '9c887c722d16b17f6e222c07',
      credential: 'cEgxmCoUP1zrLKTq',
    },
    {
      urls: 'turn:global.relay.metered.ca:443',
      username: '9c887c722d16b17f6e222c07',
      credential: 'cEgxmCoUP1zrLKTq',
    },
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username: '9c887c722d16b17f6e222c07',
      credential: 'cEgxmCoUP1zrLKTq',
    },
  ],
};

function createPeerHelpers(pc, onRemoteStream, onState) {
  const remoteStream = new MediaStream();
  const pendingIce = [];

  pc.ontrack = (event) => {
    const incoming = event.streams?.[0]?.getTracks() || (event.track ? [event.track] : []);
    incoming.forEach((track) => {
      if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
    });
    // Pass a fresh MediaStream wrapper so React effects re-run when video tracks arrive after audio.
    onRemoteStream?.(new MediaStream(remoteStream.getTracks()));
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') {
      onState?.('connected');
    } else if (pc.connectionState === 'failed') {
      onState?.('failed');
    }
  };

  const addIceSafe = (candData) => {
    if (!candData) return;
    if (pc.remoteDescription) {
      pc.addIceCandidate(new RTCIceCandidate(candData)).catch(() => {});
    } else {
      pendingIce.push(candData);
    }
  };

  const flushIce = () => {
    while (pendingIce.length > 0) {
      const next = pendingIce.shift();
      pc.addIceCandidate(new RTCIceCandidate(next)).catch(() => {});
    }
  };

  return { addIceSafe, flushIce };
}

function createMediaControls({ pc, localStream, type, onLocalStream }) {
  let currentFacing = 'user';

  const toggleMute = () => {
    const track = localStream.getAudioTracks()[0];
    if (!track) return false;
    track.enabled = !track.enabled;
    return !track.enabled;
  };

  const toggleCamera = () => {
    const track = localStream.getVideoTracks()[0];
    if (!track) return false;
    track.enabled = !track.enabled;
    return !track.enabled;
  };

  const flipCamera = async () => {
    if (type !== 'video') return currentFacing;
    const nextFacing = currentFacing === 'user' ? 'environment' : 'user';
    const oldTrack = localStream.getVideoTracks()[0] || null;
    const wasEnabled = oldTrack ? oldTrack.enabled : true;

    // Release active camera first so Android WebView can open the other lens.
    if (oldTrack) {
      oldTrack.stop();
      localStream.removeTrack(oldTrack);
    }

    let newStream = null;
    try {
      newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
    } catch {
      try {
        newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
        });
      } catch {
        return currentFacing;
      }
    }

    const newTrack = newStream.getVideoTracks()[0];
    if (!newTrack) return currentFacing;

    newTrack.enabled = wasEnabled;
    localStream.addTrack(newTrack);

    const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video' || !s.track);
    if (videoSender) {
      await videoSender.replaceTrack(newTrack).catch(() => {});
    }

    currentFacing = nextFacing;
    onLocalStream?.(new MediaStream(localStream.getTracks()));
    return currentFacing;
  };

  return { toggleMute, toggleCamera, flipCamera };
}

export async function startCallSession({
  roomCode,
  myName,
  type = 'audio',
  onLocalStream,
  onRemoteStream,
  onState,
  onEnded,
}) {
  const user = await ensureSignedIn();
  const localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: type === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
  });
  onLocalStream?.(localStream);

  const pc = new RTCPeerConnection(RTC_CONFIG);
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  const { addIceSafe, flushIce } = createPeerHelpers(pc, onRemoteStream, onState);

  const callRef = doc(collection(db, 'rooms', roomCode, 'calls'));
  const offerCandidatesRef = collection(callRef, 'offerCandidates');
  const answerCandidatesRef = collection(callRef, 'answerCandidates');

  let cleaned = false;
  let unsubCall = () => {};
  let unsubAns = () => {};

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    unsubCall();
    unsubAns();
    localStream.getTracks().forEach((t) => t.stop());
    pc.close();
  };

  pc.onicecandidate = (event) => {
    if (event.candidate && !cleaned) {
      addDoc(offerCandidatesRef, event.candidate.toJSON()).catch(() => {});
    }
  };

  const offerDesc = await pc.createOffer();
  await pc.setLocalDescription(offerDesc);

  await setDoc(callRef, {
    callerUid: user.uid,
    callerName: (myName || 'Partner').slice(0, 20),
    type,
    status: 'ringing',
    offer: { type: offerDesc.type, sdp: offerDesc.sdp },
    createdAt: Date.now(),
  });

  onState?.('ringing');

  unsubCall = onSnapshot(callRef, async (snap) => {
    if (!snap.exists() || cleaned) return;
    const data = snap.data();
    if (data.answer && !pc.currentRemoteDescription) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        flushIce();
        onState?.('connected');
      } catch (err) {
        console.error('Failed to set remote answer:', err);
      }
    }
    if (data.status === 'ended' || data.status === 'declined') {
      cleanup();
      onEnded?.(data.status);
    }
  });

  unsubAns = onSnapshot(answerCandidatesRef, (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type === 'added' && !cleaned) {
        addIceSafe(change.doc.data());
      }
    });
  });

  const hangup = async () => {
    if (!cleaned) {
      await updateDoc(callRef, { status: 'ended', endedAt: Date.now() }).catch(() => {});
    }
    cleanup();
    onEnded?.('ended');
  };

  const { toggleMute, toggleCamera, flipCamera } = createMediaControls({
    pc,
    localStream,
    type,
    onLocalStream,
  });

  return { callId: callRef.id, hangup, toggleMute, toggleCamera, flipCamera };
}

export async function answerCallSession({
  roomCode,
  callId,
  type = 'audio',
  onLocalStream,
  onRemoteStream,
  onState,
  onEnded,
}) {
  await ensureSignedIn();
  const callRef = doc(db, 'rooms', roomCode, 'calls', callId);
  const snap = await getDoc(callRef);
  if (!snap.exists() || snap.data().status !== 'ringing') {
    throw new Error('Call is no longer active.');
  }
  const data = snap.data();

  const localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: type === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
  });
  onLocalStream?.(localStream);

  const pc = new RTCPeerConnection(RTC_CONFIG);
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  const { addIceSafe, flushIce } = createPeerHelpers(pc, onRemoteStream, onState);

  const offerCandidatesRef = collection(callRef, 'offerCandidates');
  const answerCandidatesRef = collection(callRef, 'answerCandidates');

  let cleaned = false;
  let unsubCall = () => {};
  let unsubOffer = () => {};

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    unsubCall();
    unsubOffer();
    localStream.getTracks().forEach((t) => t.stop());
    pc.close();
  };

  pc.onicecandidate = (event) => {
    if (event.candidate && !cleaned) {
      addDoc(answerCandidatesRef, event.candidate.toJSON()).catch(() => {});
    }
  };

  await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
  flushIce();
  const answerDesc = await pc.createAnswer();
  await pc.setLocalDescription(answerDesc);

  await updateDoc(callRef, {
    answer: { type: answerDesc.type, sdp: answerDesc.sdp },
    status: 'connected',
  });

  onState?.('connected');

  unsubOffer = onSnapshot(offerCandidatesRef, (snapCand) => {
    snapCand.docChanges().forEach((change) => {
      if (change.type === 'added' && !cleaned) {
        addIceSafe(change.doc.data());
      }
    });
  });

  unsubCall = onSnapshot(callRef, (callSnap) => {
    if (!callSnap.exists() || cleaned) return;
    const d = callSnap.data();
    if (d.status === 'ended' || d.status === 'declined') {
      cleanup();
      onEnded?.(d.status);
    }
  });

  const hangup = async () => {
    if (!cleaned) {
      await updateDoc(callRef, { status: 'ended', endedAt: Date.now() }).catch(() => {});
    }
    cleanup();
    onEnded?.('ended');
  };

  const { toggleMute, toggleCamera, flipCamera } = createMediaControls({
    pc,
    localStream,
    type,
    onLocalStream,
  });

  return { callId, hangup, toggleMute, toggleCamera, flipCamera };
}

export async function declineCall(roomCode, callId) {
  await ensureSignedIn();
  await updateDoc(doc(db, 'rooms', roomCode, 'calls', callId), {
    status: 'declined',
    endedAt: Date.now(),
  }).catch(() => {});
}

export function subscribeIncomingCalls(roomCode, myUid, onIncoming) {
  const q = query(
    collection(db, 'rooms', roomCode, 'calls'),
    where('status', '==', 'ringing'),
    limit(5),
  );
  return onSnapshot(q, (snap) => {
    const now = Date.now();
    let active = null;
    snap.forEach((d) => {
      const data = d.data();
      if (data.callerUid !== myUid && now - (data.createdAt || 0) < 60000) {
        if (!active || data.createdAt > active.createdAt) {
          active = { id: d.id, ...data };
        }
      }
    });
    onIncoming(active);
  });
}
