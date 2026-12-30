import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { deduplicateRooms, formatLastSeen, other, pretty } from '../lib/helpers';
import {
  deleteChatMessage,
  listUserRooms,
  notifyPushRelay,
  reactToChatMessage,
  sendChatMessage,
  subscribeChatMessages,
  subscribeLatestMessage,
  subscribeRoomPlayers,
  touchChatSeen,
} from '../lib/firebaseSync';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { Avatar } from './Avatar';

const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

function formatCallDuration(secs) {
  if (!secs || secs < 1) return '';
  const m = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function formatMsgTime(ts) {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function formatConvTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return formatMsgTime(ts);
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  try {
    return new Intl.DateTimeFormat([], { month: 'short', day: 'numeric' }).format(d);
  } catch {
    return '';
  }
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = '';
        for (const q of [0.8, 0.65, 0.5, 0.35]) {
          dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= 500000) break;
        }
        if (dataUrl.length > 580000) {
          reject(new Error('Image is too large even after compression.'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image.'));
    };
    img.src = url;
  });
}

export default function ChatTab({ onBack, onOpenFriends, onStartCall, callActive }) {
  const { session, now } = useSession();
  const { showToast } = useFeedback();
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobilePane, setMobilePane] = useState('list');
  const [chatTarget, setChatTarget] = useState(() => ({
    roomCode: session.code,
    role: session.role,
    myName: session.me.name,
    partnerName: session.them?.name || '',
  }));
  const [partnerSeenAt, setPartnerSeenAt] = useState(session.them?.chatSeenAt || 0);
  const [partnerLastSeenAt, setPartnerLastSeenAt] = useState(session.them?.lastSeenAt || 0);
  const [livePartnerName, setLivePartnerName] = useState(session.them?.name || '');
  const [livePartnerPhoto, setLivePartnerPhoto] = useState(session.them?.photoUrl || '');
  const [livePartnerUid, setLivePartnerUid] = useState(session.them?.uid || '');

  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(true);
  const [latestByRoom, setLatestByRoom] = useState({});
  const [text, setText] = useState('');
  const [imageData, setImageData] = useState('');
  const [pickingImage, setPickingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [reactingId, setReactingId] = useState(null);
  const [viewportHeight, setViewportHeight] = useState(null);
  const [lightboxImg, setLightboxImg] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const inputRef = useRef(null);
  const msgRefs = useRef(new Map());

  useEffect(() => {
    const onNativeBack = (e) => {
      if (lightboxImg) {
        setLightboxImg('');
        e.preventDefault();
        return;
      }
      if (mobilePane === 'thread' && window.innerWidth <= 759) {
        setMobilePane('list');
        e.preventDefault();
      }
    };
    window.addEventListener('samemoon:back', onNativeBack);
    return () => window.removeEventListener('samemoon:back', onNativeBack);
  }, [lightboxImg, mobilePane]);

  const bottomRef = useRef(null);
  const fileRef = useRef(null);
  const lastMarkedRef = useRef(session.me?.chatSeenAt || 0);

  const myUid = auth.currentUser?.uid || session.me.uid;
  const activeCode = chatTarget.roomCode || session.code;
  const activeRole = chatTarget.role || session.role;
  const activeMyName = chatTarget.myName || session.me.name;
  const theirName = livePartnerName || chatTarget.partnerName || 'your partner';
  const theirChatSeenAt = partnerSeenAt;

  useEffect(() => {
    setChatTarget({
      roomCode: session.code,
      role: session.role,
      myName: session.me.name,
      partnerName: session.them?.name || '',
    });
  }, [session?.code]);

  useEffect(() => {
    let active = true;
    setLoadingRooms(true);
    listUserRooms()
      .then((list) => {
        if (!active) return;
        setRooms(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRooms(false);
      });
    return () => {
      active = false;
    };
  }, [session?.code, session?.them?.name]);

  useEffect(() => {
    if (!activeCode) return;
    let active = true;
    lastMarkedRef.current = 0;
    setMessages([]);
    setLoadingMsgs(true);
    setReactingId(null);
    setReplyTarget(null);
    setPartnerSeenAt(0);
    setPartnerLastSeenAt(0);
    setLivePartnerName(chatTarget.partnerName || '');
    setLivePartnerPhoto('');
    setLivePartnerUid('');
    const unsubMsgs = subscribeChatMessages(activeCode, (list) => {
      if (!active) return;
      setMessages(list);
      setLoadingMsgs(false);
    });
    const unsubPlayers = subscribeRoomPlayers(activeCode, (players) => {
      if (!active) return;
      const resolvedRole =
        players.a?.uid === myUid
          ? 'a'
          : players.b?.uid === myUid
            ? 'b'
            : activeRole;
      if (resolvedRole !== activeRole) {
        setChatTarget((prev) =>
          prev.roomCode === activeCode ? { ...prev, role: resolvedRole } : prev,
        );
      }
      const meRec = players[resolvedRole];
      const rawThem = players[other(resolvedRole)];
      const themRec = rawThem && rawThem.uid !== myUid ? rawThem : null;
      if (meRec?.chatSeenAt && meRec.chatSeenAt > lastMarkedRef.current) {
        lastMarkedRef.current = meRec.chatSeenAt;
      }
      if (themRec?.chatSeenAt) {
        setPartnerSeenAt(themRec.chatSeenAt);
      }
      if (themRec?.lastSeenAt) {
        setPartnerLastSeenAt(themRec.lastSeenAt);
      }
      if (themRec?.name) {
        setLivePartnerName(themRec.name);
      }
      setLivePartnerPhoto(themRec?.photoUrl || '');
      setLivePartnerUid(themRec?.uid || '');
    });
    return () => {
      active = false;
      unsubMsgs();
      unsubPlayers();
    };
  }, [activeCode, activeRole]);

  useEffect(() => {
    if (!activeCode || !activeRole) return;
    const markSeen = () => {
      if (document.hidden) return;
      const latestPartnerAt = messages.reduce(
        (max, m) => (m.uid !== myUid && m.at > max ? m.at : max),
        0,
      );
      if (latestPartnerAt > lastMarkedRef.current || lastMarkedRef.current === 0) {
        lastMarkedRef.current = Math.max(latestPartnerAt, Date.now());
        touchChatSeen(activeCode, activeRole).catch(() => {});
      }
    };
    markSeen();
    document.addEventListener('visibilitychange', markSeen);
    return () => document.removeEventListener('visibilitychange', markSeen);
  }, [activeCode, activeRole, messages, myUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, mobilePane]);

  useEffect(() => {
    if (mobilePane !== 'thread' || typeof window === 'undefined' || !window.visualViewport) {
      setViewportHeight(null);
      return undefined;
    }
    const vv = window.visualViewport;
    const syncHeight = () => {
      if (window.innerWidth <= 759) {
        setViewportHeight(Math.round(vv.height));
        setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
        }, 60);
      } else {
        setViewportHeight(null);
      }
    };
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    window.addEventListener('resize', syncHeight);
    return () => {
      vv.removeEventListener('resize', syncHeight);
      window.removeEventListener('resize', syncHeight);
    };
  }, [mobilePane]);

  const handleSelectConversation = (entry) => {
    if (entry.roomCode !== activeCode) {
      setMessages([]);
      setLoadingMsgs(true);
      setReactingId(null);
      setLivePartnerName(entry.partnerName || '');
    }
    setChatTarget({
      roomCode: entry.roomCode,
      role: entry.role,
      myName: entry.myName || session.me.name,
      partnerName: entry.partnerName || '',
    });
    setMobilePane('thread');
  };

  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file.');
      return;
    }
    setPickingImage(true);
    try {
      const compressed = await compressImageFile(file);
      setImageData(compressed);
    } catch (err) {
      console.error(err);
      showToast(err?.message || "Couldn't process that image.");
    } finally {
      setPickingImage(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if ((!trimmed && !imageData) || sending || pickingImage) return;
    const pendingImg = imageData;
    const pendingReply = replyTarget;
    setSending(true);
    setText('');
    setImageData('');
    setReplyTarget(null);
    try {
      await sendChatMessage(activeCode, activeMyName, trimmed, pendingImg, pendingReply);
      const targetUid = livePartnerUid || (activeCode === session.code ? session.them?.uid : '');
      if (targetUid && targetUid !== myUid) {
        notifyPushRelay({
          targetUid,
          title: activeMyName,
          body: trimmed || 'Sent a photo',
          data: { roomCode: activeCode, type: 'chat' },
        });
      }
    } catch (err) {
      console.error(err);
      setText(trimmed);
      setImageData(pendingImg);
      setReplyTarget(pendingReply);
      showToast("Couldn't send message. Try again.");
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (msgId, emoji, isSame) => {
    setReactingId(null);
    try {
      await reactToChatMessage(activeCode, msgId, emoji, isSame);
    } catch (err) {
      console.error(err);
      showToast("Couldn't update reaction.");
    }
  };

  const handleDeleteMessage = async (msgId) => {
    setReactingId(null);
    try {
      await deleteChatMessage(activeCode, msgId);
      showToast('Message deleted');
    } catch (err) {
      console.error(err);
      showToast("Couldn't delete message.");
    }
  };

  const handleDownloadImage = (src) => {
    if (!src) return;
    try {
      const a = document.createElement('a');
      a.href = src;
      a.download = `samemoon-${Date.now()}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('Photo downloaded');
    } catch {
      showToast("Couldn't download photo.");
    }
  };

  const deduped = rooms.length > 0
    ? deduplicateRooms(rooms, session.code)
    : [
        {
          roomCode: session.code,
          role: session.role,
          partnerName: session.them?.name || '',
        },
      ];
  const withPartners = deduped.filter(
    (entry) =>
      entry.partnerName ||
      entry.partnerUid ||
      (entry.roomCode === session.code && session.them?.name),
  );
  const conversations = withPartners.length > 0 ? withPartners : deduped;
  const convCodesKey = conversations.map((c) => c.roomCode).join(',');

  useEffect(() => {
    const codes = convCodesKey ? convCodesKey.split(',') : [];
    if (codes.length === 0) return undefined;
    const unsubs = codes.map((code) =>
      subscribeLatestMessage(code, (msg) => {
        setLatestByRoom((prev) => ({ ...prev, [code]: msg }));
      }),
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [convCodesKey]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredConversations = normalizedQuery
    ? conversations.filter((entry) => {
        const name = (
          entry.partnerName ||
          (entry.roomCode === session.code && session.them?.name) ||
          ''
        ).toLowerCase();
        return name.includes(normalizedQuery) || entry.roomCode.toLowerCase().includes(normalizedQuery);
      })
    : conversations;

  return (
    <div className={`chat-split ${mobilePane === 'thread' ? 'show-thread' : 'show-list'}`}>
      <aside className="card chat-sidebar" aria-label="Conversations">
        <div className="chat-list-topbar">
          {onBack ? (
            <button
              type="button"
              className="chat-icon-nav"
              onClick={onBack}
              aria-label="Back to home"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          ) : (
            <span className="chat-icon-spacer" />
          )}
          <h2>Chats</h2>
          {onOpenFriends ? (
            <button
              type="button"
              className="chat-icon-nav"
              onClick={onOpenFriends}
              aria-label="Pair with someone"
              title="Pair with someone"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="8.5" cy="7" r="4" />
                <line x1="20" y1="8" x2="20" y2="14" />
                <line x1="23" y1="11" x2="17" y2="11" />
              </svg>
            </button>
          ) : (
            <span className="chat-icon-spacer" />
          )}
        </div>

        <div className="chat-search-box">
          <svg className="chat-search-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search chats"
          />
          {searchQuery && (
            <button
              type="button"
              className="chat-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        {loadingRooms ? (
          <p className="small dim chat-loading-copy">Loading chats…</p>
        ) : filteredConversations.length === 0 ? (
          <p className="small dim chat-loading-copy">No matching chats.</p>
        ) : (
          <div className="chat-conv-list">
            {filteredConversations.map((entry, idx) => {
              const isActive = entry.roomCode === activeCode;
              const isGameRoom = entry.roomCode === session.code;
              const label =
                entry.partnerName ||
                (isGameRoom && session.them?.name) ||
                'Waiting for partner';
              const latest = latestByRoom[entry.roomCode];
              const previewText = latest
                ? latest.call
                  ? latest.call.type === 'video'
                    ? 'Video call'
                    : 'Voice call'
                  : latest.image && !latest.text
                    ? 'Sent a photo'
                    : `${latest.uid === myUid ? 'You: ' : ''}${latest.text || ''}`
                : isGameRoom && session.them?.name
                  ? 'Playing together'
                  : 'Tap to message';
              const timeLabel = latest?.at
                ? formatConvTime(latest.at)
                : isGameRoom
                  ? 'Now'
                  : '';

              return (
                <button
                  key={entry.roomCode}
                  type="button"
                  className={'chat-conv-item' + (isActive ? ' active' : '')}
                  onClick={() => handleSelectConversation(entry)}
                >
                  <Avatar
                    name={entry.partnerName || (isGameRoom && session.them?.name) ? label : '?'}
                    photoUrl={entry.partnerPhotoUrl || (isGameRoom ? session.them?.photoUrl : '')}
                    uid={entry.partnerUid || (isGameRoom ? session.them?.uid : '')}
                    className={`friend-avatar av-${idx % 4}`}
                  />
                  <span className="chat-conv-copy">
                    <span className="chat-conv-name">{label}</span>
                    <span className="chat-conv-preview">{previewText}</span>
                  </span>
                  <span className="chat-conv-meta">
                    {timeLabel && <span className="chat-conv-tag">{timeLabel}</span>}
                    {isActive ? (
                      <span className="chat-conv-dot" aria-hidden="true" />
                    ) : (
                      <svg className="chat-conv-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      <div
        className="card chat-card chat-thread"
        style={viewportHeight ? { height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px` } : undefined}
      >
        <div className="chat-header-row">
          <button
            type="button"
            className="chat-icon-nav chat-list-back"
            onClick={() => setMobilePane('list')}
            aria-label="Back to chats"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <Avatar
            name={livePartnerName || chatTarget.partnerName ? theirName : '?'}
            photoUrl={livePartnerPhoto}
            uid={livePartnerUid}
            className="chat-header-avatar"
          />
          <div className="chat-header">
            <h2>{livePartnerName || chatTarget.partnerName ? theirName : 'Waiting for partner'}</h2>
            <p className="small dim chat-presence-sub">
              {(() => {
                const isOnlineNow = Boolean(partnerLastSeenAt && now - partnerLastSeenAt < 45000);
                if (!(livePartnerName || chatTarget.partnerName)) return pretty(activeCode);
                return (
                  <>
                    <span className={'dot' + (isOnlineNow ? ' on' : '')} />
                    <span>{isOnlineNow ? 'Online now' : formatLastSeen(partnerLastSeenAt, now)}</span>
                  </>
                );
              })()}
            </p>
          </div>
          {onStartCall && (livePartnerName || chatTarget.partnerName) && (
            <div className="chat-call-actions">
              <button
                type="button"
                className="chat-call-btn"
                disabled={callActive}
                onClick={() => onStartCall('video', activeCode, theirName, livePartnerUid)}
                aria-label="Video call"
                title="Video call"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
              </button>
              <button
                type="button"
                className="chat-call-btn"
                disabled={callActive}
                onClick={() => onStartCall('audio', activeCode, theirName, livePartnerUid)}
                aria-label="Voice call"
                title="Voice call"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              </button>
            </div>
          )}
        </div>

        <div className="chat-list" aria-live="polite" onClick={() => setReactingId(null)}>
          {loadingMsgs ? (
            <p className="small dim chat-empty">Loading messages…</p>
          ) : messages.length === 0 ? (
            <p className="small dim chat-empty">
              {`Say hi to ${theirName} — your messages & photos stay saved here.`}
            </p>
          ) : (
            messages.map((m) => {
              if (m.call) {
                const isVideo = m.call.type === 'video';
                const dur = formatCallDuration(m.call.duration);
                const statusLabel =
                  m.call.status === 'declined'
                    ? 'Declined'
                    : m.call.status === 'missed'
                      ? 'Missed'
                      : dur || 'Ended';
                return (
                  <div key={m.id} className="chat-call-log">
                    <span className="chat-call-log-icon" aria-hidden="true">
                      {isVideo ? '📹' : '📞'}
                    </span>
                    <span className="chat-call-log-text">
                      <strong>{isVideo ? 'Video call' : 'Voice call'}</strong>
                      <span>{` · ${statusLabel}`}</span>
                    </span>
                    <span className="small dim">{formatMsgTime(m.at)}</span>
                  </div>
                );
              }
              const isMe = m.uid === myUid;
              const seen = isMe && theirChatSeenAt >= (m.at || 0);
              const rxMap = m.reactions && typeof m.reactions === 'object' ? m.reactions : {};
              const myReaction = rxMap[myUid] || '';
              const grouped = Object.values(rxMap).reduce((acc, em) => {
                if (typeof em === 'string' && em) acc[em] = (acc[em] || 0) + 1;
                return acc;
              }, {});
              const reactionEntries = Object.entries(grouped);

              return (
                <div
                  key={m.id}
                  ref={(el) => {
                    if (el) msgRefs.current.set(m.id, el);
                    else msgRefs.current.delete(m.id);
                  }}
                  className={'chat-msg-wrap ' + (isMe ? 'me' : 'them')}
                  onClick={(e) => e.stopPropagation()}
                >
                  {reactingId === m.id && (
                    <div className="reaction-picker" role="toolbar" aria-label="Message actions">
                      <button
                        type="button"
                        className="reaction-reply-btn"
                        onClick={() => {
                          setReactingId(null);
                          setReplyTarget({
                            id: m.id,
                            name: isMe ? activeMyName : theirName,
                            text: m.text || (m.image ? '📷 Photo' : ''),
                          });
                          setTimeout(() => inputRef.current?.focus(), 40);
                        }}
                        aria-label="Reply to message"
                        title="Reply"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="9 17 4 12 9 7" />
                          <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                        </svg>
                      </button>
                      {REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className={'reaction-opt' + (myReaction === emoji ? ' active' : '')}
                          onClick={() => handleReact(m.id, emoji, myReaction === emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                      {isMe && (
                        <button
                          type="button"
                          className="reaction-delete-btn"
                          onClick={() => handleDeleteMessage(m.id)}
                          aria-label="Delete message"
                          title="Delete message"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      )}
                    </div>
                  )}

                  <div className={'chat-bubble-row ' + (isMe ? 'me' : 'them')}>
                    <button
                      type="button"
                      className="react-trigger"
                      onClick={() => setReactingId((id) => (id === m.id ? null : m.id))}
                      aria-label="React to message"
                      title="React"
                    >
                      ☺
                    </button>

                    <div
                      className={'chat-bubble ' + (isMe ? 'me' : 'them')}
                      onClick={() => setReactingId((id) => (id === m.id ? null : m.id))}
                    >
                      {m.replyTo && (
                        <button
                          type="button"
                          className="chat-reply-quote"
                          onClick={(e) => {
                            e.stopPropagation();
                            const targetEl = msgRefs.current.get(m.replyTo.id);
                            targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                        >
                          <strong>{m.replyTo.name}</strong>
                          <span>{m.replyTo.text}</span>
                        </button>
                      )}
                      {m.image && (
                        <img
                          src={m.image}
                          alt="Shared in chat"
                          className="chat-img"
                          loading="lazy"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLightboxImg(m.image);
                          }}
                        />
                      )}
                      {m.text && <p>{m.text}</p>}
                      <span className="chat-time">
                        <span>{formatMsgTime(m.at)}</span>
                        {isMe && (
                          <span
                            className={'receipt-dots' + (seen ? ' seen' : '')}
                            aria-label={seen ? 'Seen' : 'Sent'}
                            title={seen ? 'Seen' : 'Sent'}
                          >
                            <span className="receipt-dot" />
                            {seen && <span className="receipt-dot" />}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {reactionEntries.length > 0 && (
                    <div className="reaction-bar">
                      {reactionEntries.map(([emoji, count]) => (
                        <button
                          key={emoji}
                          type="button"
                          className={'reaction-badge' + (myReaction === emoji ? ' mine' : '')}
                          onClick={() => handleReact(m.id, emoji, myReaction === emoji)}
                        >
                          <span>{emoji}</span>
                          {count > 1 && <span>{count}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {replyTarget && (
          <div className="chat-reply-bar">
            <div className="chat-reply-bar-copy">
              <strong>{`Replying to ${replyTarget.name}`}</strong>
              <span>{replyTarget.text}</span>
            </div>
            <button
              type="button"
              className="chat-search-clear"
              onClick={() => setReplyTarget(null)}
              aria-label="Cancel reply"
            >
              ×
            </button>
          </div>
        )}

        {imageData && (
          <div className="chat-preview">
            <img src={imageData} alt="Selected preview" />
            <button
              type="button"
              className="chat-preview-clear"
              onClick={() => setImageData('')}
              aria-label="Remove image"
            >
              ×
            </button>
          </div>
        )}

        <form className="chat-form" onSubmit={handleSend}>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handlePickImage}
          />
          <div className="chat-input-pill">
            <button
              type="button"
              className="chat-attach"
              onClick={() => fileRef.current?.click()}
              disabled={pickingImage || sending}
              aria-label="Attach image"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
            </button>
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => {
                setTimeout(() => {
                  bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                }, 150);
              }}
              maxLength={600}
              placeholder="Type something..."
              aria-label="Message"
            />
          </div>
          <button
            type="submit"
            className="primary chat-send-icon"
            disabled={(!text.trim() && !imageData) || sending || pickingImage}
            aria-label="Send message"
            title="Send message"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          </button>
        </form>
      </div>

      {lightboxImg && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setLightboxImg('')}
        >
          <div className="chat-lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="chat-lightbox-btn"
              onClick={() => handleDownloadImage(lightboxImg)}
            >
              Download
            </button>
            <button
              type="button"
              className="chat-lightbox-btn close"
              onClick={() => setLightboxImg('')}
              aria-label="Close image"
            >
              ×
            </button>
          </div>
          <img
            src={lightboxImg}
            alt="Full size"
            className="chat-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
