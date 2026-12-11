import { useEffect, useRef, useState } from 'react';
import { createSession, newCode, pretty } from '../lib/helpers';
import {
  changeAccountPassword,
  claimUsername,
  createRoom,
  getMyProfilePhoto,
  getMyUsername,
  isValidUsernameFormat,
  linkEmailAccount,
  normalizeUsername,
  saveProfilePhoto,
  saveUserRoomRef,
} from '../lib/firebaseSync';
import { useSession } from '../context/SessionContext';
import { useFeedback } from '../context/FeedbackContext';
import { Avatar } from './Avatar';
import { PhotoCropModal } from './PhotoCropModal';
import { PasswordInput } from './PasswordInput';

export function ProfileScreen({ onBack, onShare, onLeave, leaveArmed }) {
  const { session, commit, enterSession, authUser, refreshAuthUser } = useSession();
  const { showToast } = useFeedback();
  const [unpairBusy, setUnpairBusy] = useState(false);

  const [email, setEmail] = useState('');
  const [linkPw, setLinkPw] = useState('');
  const [savingAuth, setSavingAuth] = useState(false);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [myUsername, setMyUsername] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);
  const [myPhoto, setMyPhoto] = useState(() => session.me?.photoUrl || '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const photoInputRef = useRef(null);
  const [themePref, setThemePref] = useState(() => {
    try {
      const saved = localStorage.getItem('color-scheme');
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  });

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== 'color-scheme') return;
      const val = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
      setThemePref(val);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.content = val === 'system' ? 'light dark' : val;
      if (val === 'system') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = val;
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleThemeChange = (next) => {
    setThemePref(next);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = next === 'system' ? 'light dark' : next;
    if (next === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    try {
      if (next === 'system') localStorage.removeItem('color-scheme');
      else localStorage.setItem('color-scheme', next);
    } catch {}
  };

  const hasEmail = Boolean(authUser && !authUser.isAnonymous && authUser.email);

  useEffect(() => {
    let active = true;
    getMyUsername()
      .then((u) => {
        if (!active || !u) return;
        setMyUsername(u);
        setUsernameInput(u);
      })
      .catch(() => {});
    getMyProfilePhoto()
      .then((url) => {
        if (!active) return;
        if (url) setMyPhoto(url);
      })
      .catch(() => {});
    const handleUnpair = async () => {
    if (unpairBusy) return;
    setUnpairBusy(true);
    try {
      const code = newCode();
      const { role, me, them } = await createRoom(code, session.me.name);
      enterSession(createSession(code, role, me, them));
      showToast('Unpaired — your chats are still saved');
      onBack();
    } catch (err) {
      console.error(err);
      showToast("Couldn't unpair right now.");
    } finally {
      setUnpairBusy(false);
    }
  };

  return () => {
      active = false;
    };
  }, [authUser?.uid]);

  const handlePickPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !hasEmail) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file.');
      return;
    }
    setCropFile(file);
  };

  const handleSaveCroppedPhoto = async (compressed) => {
    setCropFile(null);
    if (!compressed || !hasEmail) return;
    setPhotoBusy(true);
    try {
      await saveProfilePhoto(compressed, session.code, session.role);
      setMyPhoto(compressed);
      commit((cur) => ({
        ...cur,
        me: { ...cur.me, photoUrl: compressed },
      }));
      showToast('Profile picture updated');
    } catch (err) {
      console.error(err);
      showToast(err?.message || "Couldn't upload profile picture.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!hasEmail) return;
    setPhotoBusy(true);
    try {
      await saveProfilePhoto('', session.code, session.role);
      setMyPhoto('');
      commit((cur) => ({
        ...cur,
        me: { ...cur.me, photoUrl: '' },
      }));
      showToast('Profile picture removed');
    } catch (err) {
      console.error(err);
      showToast("Couldn't remove profile picture.");
    } finally {
      setPhotoBusy(false);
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

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!email.trim() || linkPw.length < 6) {
      setPwError('Use a valid email and a password of 6+ characters.');
      return;
    }
    setSavingAuth(true);
    try {
      await linkEmailAccount(email.trim(), linkPw);
      await saveUserRoomRef(session.code, session.role);
      refreshAuthUser();
      setEmail('');
      setLinkPw('');
      showToast('Account saved');
    } catch (err) {
      console.error(err);
      setPwError(err?.message || 'Could not save account. Try another email.');
    } finally {
      setSavingAuth(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!currentPw) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPw.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await changeAccountPassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      showToast('Password updated');
    } catch (err) {
      console.error(err);
      const code = err?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPwError('Current password is incorrect.');
      } else if (code === 'auth/weak-password') {
        setPwError('Choose a stronger password (6+ characters).');
      } else {
        setPwError(err?.message || 'Could not change password. Try again.');
      }
    } finally {
      setPwBusy(false);
    }
  };

  const handleUnpair = async () => {
    if (unpairBusy) return;
    setUnpairBusy(true);
    try {
      const code = newCode();
      const { role, me, them } = await createRoom(code, session.me.name);
      enterSession(createSession(code, role, me, them));
      showToast('Unpaired — your chats are still saved');
      onBack();
    } catch (err) {
      console.error(err);
      showToast("Couldn't unpair right now.");
    } finally {
      setUnpairBusy(false);
    }
  };

  return (
    <div className="stack">
      <PhotoCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onSave={handleSaveCroppedPhoto}
      />
      <div className="active-game-bar">
        <button type="button" className="back-btn" onClick={onBack}>
          ← Back
        </button>
        <div className="active-game-meta">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M5 20a7 7 0 0 1 14 0" />
          </svg>
          <span>Profile</span>
        </div>
      </div>

      <div className="card">
        <div className="profile-hero-row">
          <Avatar name={session.me.name} photoUrl={myPhoto} className="profile-avatar-lg" />
          <div className="profile-hero-copy">
            <h2>{session.me.name}</h2>
            {hasEmail && (
              <div className="profile-photo-actions">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handlePickPhoto}
                />
                <button
                  type="button"
                  className="banner-pill-btn"
                  disabled={photoBusy}
                  onClick={() => photoInputRef.current?.click()}
                >
                  {photoBusy ? 'Uploading…' : myPhoto ? 'Change photo' : 'Upload photo'}
                </button>
                {myPhoto && (
                  <button
                    type="button"
                    className="section-more-btn"
                    disabled={photoBusy}
                    onClick={handleRemovePhoto}
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="profile-meta">
          <div className="profile-row">
            <span className="small dim">Account</span>
            <span className="small">{hasEmail ? authUser.email : 'Guest session'}</span>
          </div>
          <div className="profile-row">
            <span className="small dim">Room code</span>
            <span className="small">{pretty(session.code)}</span>
          </div>
          {session.them && (
            <div className="profile-row">
              <span className="small dim">Partner</span>
              <span className="profile-partner-pill">
                <Avatar
                  name={session.them.name}
                  photoUrl={session.them.photoUrl}
                  uid={session.them.uid}
                  className="partner-mini-avatar"
                />
                <span className="small">{session.them.name}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="theme-card-row">
          <div>
            <p className="me-t">Appearance</p>
            <h2>Theme</h2>
          </div>
          <div className="theme-segmented" role="radiogroup" aria-label="Color theme">
            {[
              { id: 'system', label: 'Auto' },
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={themePref === opt.id}
                className={'theme-seg-btn' + (themePref === opt.id ? ' active' : '')}
                onClick={() => handleThemeChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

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
          Claim a unique username so friends can connect with you directly — no link needed.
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

      {hasEmail ? (
        <form className="card" onSubmit={handleChangePassword}>
          <h2>Change password</h2>
          <p className="small dim">
            Update the password you use to sign back in to your space.
          </p>
          <label>
            Current password
            <PasswordInput
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            New password
            <PasswordInput
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              autoComplete="new-password"
              placeholder="6+ characters"
              minLength={6}
              required
            />
          </label>
          <label>
            Confirm new password
            <PasswordInput
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              autoComplete="new-password"
              placeholder="Repeat new password"
              minLength={6}
              required
            />
          </label>
          <button type="submit" className="primary" disabled={pwBusy}>
            {pwBusy ? 'Updating…' : 'Update password'}
          </button>
          {pwError && (
            <p className="small them-t" role="alert">
              {pwError}
            </p>
          )}
        </form>
      ) : (
        <form className="card" onSubmit={handleSaveAccount}>
          <h2>Save your account</h2>
          <p className="small dim">
            Link an email &amp; password so you can sign back in anytime and change your password here.
          </p>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>
          <label>
            Password
            <PasswordInput
              value={linkPw}
              onChange={(e) => setLinkPw(e.target.value)}
              placeholder="6+ characters"
              autoComplete="new-password"
              minLength={6}
              required
            />
          </label>
          <button type="submit" className="primary" disabled={savingAuth}>
            {savingAuth ? 'Saving…' : 'Save account'}
          </button>
          {pwError && (
            <p className="small them-t" role="alert">
              {pwError}
            </p>
          )}
        </form>
      )}

      {(onShare || onLeave || session.them) && (
        <div className="card">
          <h2>Room &amp; Session</h2>
          <div className="row">
            {onShare && (
              <button type="button" className="pill-outline" onClick={onShare}>
                Invite partner
              </button>
            )}
            {session.them && (
              <button
                type="button"
                className="pill-outline"
                disabled={unpairBusy}
                onClick={handleUnpair}
              >
                {unpairBusy ? 'Unpairing…' : 'Unpair (keep chats)'}
              </button>
            )}
            {onLeave && (
              <button type="button" className="pill-outline" onClick={onLeave}>
                {leaveArmed ? 'Tap again to leave' : 'Leave game'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
