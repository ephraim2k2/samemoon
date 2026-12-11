import { useEffect, useRef, useState } from 'react';
import { startIncomingRingtone, startOutgoingRingback } from '../lib/ringtone';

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
}) {
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    setMuted(false);
    setCamOff(false);
    setElapsed(0);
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
    <div className="call-overlay" role="region" aria-label="In-app call">
      {!callSession && incomingCall && (
        <div className="call-card incoming">
          <div className="call-top">
            <span className="banner-avatar call-av" aria-hidden="true">
              {(incomingCall.callerName || '?').slice(0, 1).toUpperCase()}
            </span>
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
        <div className="call-card active">
          <audio ref={remoteAudioRef} autoPlay playsInline />

          {callSession.type === 'video' && (
            <div className="call-video-stage">
              <video
                ref={remoteVideoRef}
                className="call-remote-video"
                autoPlay
                playsInline
              />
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
              <span className="banner-avatar call-av" aria-hidden="true">
                {(callSession.partnerName || '?').slice(0, 1).toUpperCase()}
              </span>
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
                <button
                  type="button"
                  className={'call-ctrl' + (camOff ? ' off' : '')}
                  onClick={() => setCamOff(onToggleCamera())}
                  aria-pressed={camOff}
                  title={camOff ? 'Camera on' : 'Camera off'}
                >
                  {camOff ? 'Cam on' : 'Cam off'}
                </button>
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
