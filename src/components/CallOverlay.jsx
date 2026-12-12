import { useEffect, useRef, useState } from 'react';
import { startIncomingRingtone, startOutgoingRingback } from '../lib/ringtone';
import { Avatar } from './Avatar';

function formatTimer(secs) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function CallOverlay({
  incomingCall,
  callSession,
  onAccept,
  onDecline,
  onHangup,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
}) {
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef(null);

  useEffect(() => {
    setMuted(false);
    setCamOff(false);
    setFlipping(false);
    setElapsed(0);
    setRemoteHasVideo(false);
    dragOffsetRef.current = { x: 0, y: 0 };
    setDragOffset({ x: 0, y: 0 });
    if (callSession) {
      const defaultSpeaker = callSession.type === 'video';
      setSpeaker(defaultSpeaker);
      try {
        window.SameMoonAudio?.setSpeaker?.(defaultSpeaker);
      } catch {}
    } else {
      setSpeaker(false);
      try {
        window.SameMoonAudio?.resetAudio?.();
      } catch {}
    }
  }, [callSession?.callId, Boolean(callSession), callSession?.type]);

  useEffect(() => {
    return () => {
      try {
        window.SameMoonAudio?.resetAudio?.();
      } catch {}
    };
  }, []);

  const handleToggleSpeaker = () => {
    const next = !speaker;
    setSpeaker(next);
    try {
      window.SameMoonAudio?.setSpeaker?.(next);
    } catch {}
  };

  const isVideoFull = callSession?.type === 'video';

  const startDrag = (clientX, clientY) => {
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      origX: dragOffsetRef.current.x,
      origY: dragOffsetRef.current.y,
    };

    const updatePosition = (nextX, nextY) => {
      if (!dragRef.current) return;
      const dx = nextX - dragRef.current.startX;
      const dy = nextY - dragRef.current.startY;
      const maxY = Math.max(80, window.innerHeight - 140);
      const maxX = Math.max(0, (window.innerWidth - 300) / 2);
      const next = {
        x: Math.min(maxX, Math.max(-maxX, dragRef.current.origX + dx)),
        y: Math.min(maxY, Math.max(0, dragRef.current.origY + dy)),
      };
      dragOffsetRef.current = next;
      setDragOffset(next);
    };

    const onMouseMove = (ev) => updatePosition(ev.clientX, ev.clientY);
    const onTouchMove = (ev) => {
      if (ev.touches && ev.touches[0]) {
        ev.preventDefault();
        updatePosition(ev.touches[0].clientX, ev.touches[0].clientY);
      }
    };
    const stopDrag = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', stopDrag);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', stopDrag);
      window.removeEventListener('touchcancel', stopDrag);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', stopDrag);
    window.addEventListener('touchcancel', stopDrag);
  };

  const handleMouseDown = (e) => {
    if (!callSession || isVideoFull || e.target.closest('button')) return;
    startDrag(e.clientX, e.clientY);
  };

  const handleTouchStart = (e) => {
    if (!callSession || isVideoFull || e.target.closest('button')) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    startDrag(touch.clientX, touch.clientY);
  };

  const handleFlipCamera = async () => {
    if (!onFlipCamera || flipping) return;
    setFlipping(true);
    try {
      await onFlipCamera();
    } finally {
      setFlipping(false);
    }
  };

  useEffect(() => {
    if (!callSession && incomingCall) {
      return startIncomingRingtone();
    }
    return undefined;
  }, [Boolean(incomingCall), Boolean(callSession), incomingCall?.id]);

  useEffect(() => {
    if (callSession?.state === 'ringing') {
      return startOutgoingRingback();
    }
    return undefined;
  }, [callSession?.state, callSession?.callId]);

  useEffect(() => {
    if (callSession?.state !== 'connected') return undefined;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [callSession?.state]);

  useEffect(() => {
    const stream = callSession?.remoteStream || null;
    if (remoteAudioRef.current && stream) {
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.play?.().catch(() => {});
    }
    if (remoteVideoRef.current && stream) {
      remoteVideoRef.current.srcObject = stream;
      remoteVideoRef.current.play?.().catch(() => {});
    }
  }, [callSession?.remoteStream, callSession?.type, callSession?.state]);

  useEffect(() => {
    const stream = callSession?.localStream || null;
    if (localVideoRef.current && stream) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [callSession?.localStream, callSession?.type, callSession?.state]);

  if (!incomingCall && !callSession) return null;

  return (
    <div
      className={
        'call-overlay' +
        (callSession ? ' is-active' : '') +
        (isVideoFull ? ' video-fullscreen' : '')
      }
      role="region"
      aria-label="In-app call"
      style={
        callSession && !isVideoFull
          ? { transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }
          : undefined
      }
    >
      {!callSession && incomingCall && (
        <div className="call-card incoming">
          <div className="call-top">
            <Avatar
              name={incomingCall.callerName || '?'}
              uid={incomingCall.callerUid || ''}
              className="banner-avatar call-av"
            />
            <div className="call-meta">
              <strong>{incomingCall.callerName || 'Partner'}</strong>
              <span className="small">
                {incomingCall.type === 'video' ? 'Incoming video call…' : 'Incoming voice call…'}
              </span>
            </div>
          </div>
          <div className="call-actions">
            <button type="button" className="call-btn decline" onClick={onDecline}>
              Decline
            </button>
            <button type="button" className="call-btn accept" onClick={onAccept}>
              Accept
            </button>
          </div>
        </div>
      )}

      {callSession && (
        <div
          className={'call-card active' + (isVideoFull ? ' video-full' : '')}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
        >
          {!isVideoFull && <span className="call-drag-handle" aria-hidden="true" />}
          <audio ref={remoteAudioRef} autoPlay playsInline />

          {callSession.type === 'video' && (
            <div className="call-video-stage">
              <video
                ref={remoteVideoRef}
                className="call-remote-video"
                autoPlay
                playsInline
                onLoadedData={() => setRemoteHasVideo(true)}
                onPlaying={() => setRemoteHasVideo(true)}
              />
              {!remoteHasVideo && (
                <div className="call-video-placeholder">
                  <Avatar
                    name={callSession.partnerName || '?'}
                    uid={callSession.partnerUid || ''}
                    photoUrl={callSession.partnerPhotoUrl || ''}
                    className="call-placeholder-avatar"
                  />
                  <span>{callSession.state === 'connected' ? 'Connecting video…' : 'Ringing…'}</span>
                </div>
              )}
              <video
                ref={localVideoRef}
                className="call-local-video"
                autoPlay
                muted
                playsInline
              />
            </div>
          )}

          <div className="call-bar">
            <div className="call-top">
              <Avatar
                name={callSession.partnerName || '?'}
                uid={callSession.partnerUid || ''}
                photoUrl={callSession.partnerPhotoUrl || ''}
                className="banner-avatar call-av"
              />
              <div className="call-meta">
                <strong>{callSession.partnerName || 'Partner'}</strong>
                <span className="small">
                  {callSession.state === 'connected'
                    ? formatTimer(elapsed)
                    : callSession.state === 'failed'
                      ? 'Connection failed'
                      : 'Ringing…'}
                </span>
              </div>
            </div>

            <div className="call-controls">
              <button
                type="button"
                className={'call-ctrl' + (muted ? ' off' : '')}
                onClick={() => setMuted(onToggleMute())}
                aria-pressed={muted}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                type="button"
                className={'call-ctrl' + (speaker ? ' on' : '')}
                onClick={handleToggleSpeaker}
                aria-pressed={speaker}
                title={speaker ? 'Switch to earpiece' : 'Switch to loudspeaker'}
              >
                {speaker ? 'Speaker on' : 'Speaker'}
              </button>
              {callSession.type === 'video' && (
                <>
                  <button
                    type="button"
                    className={'call-ctrl' + (camOff ? ' off' : '')}
                    onClick={() => setCamOff(onToggleCamera())}
                    aria-pressed={camOff}
                    title={camOff ? 'Camera on' : 'Camera off'}
                  >
                    {camOff ? 'Cam on' : 'Cam off'}
                  </button>
                  <button
                    type="button"
                    className="call-ctrl"
                    onClick={handleFlipCamera}
                    disabled={flipping}
                    title="Flip camera"
                  >
                    {flipping ? 'Flipping…' : 'Flip'}
                  </button>
                </>
              )}
              <button
                type="button"
                className="call-btn decline"
                onClick={onHangup}
              >
                End
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
