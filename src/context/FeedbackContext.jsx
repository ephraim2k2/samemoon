import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { HeartsOverlay } from '../components/HeartsOverlay';
import { ConfettiOverlay } from '../components/ConfettiOverlay';

const FeedbackContext = createContext(null);

const CONFETTI_COLORS = ['#7c3aed', '#e11d74', '#0d9488', '#f59e0b', '#38bdf8', '#a78bfa'];

export function FeedbackProvider({ children }) {
  const [toastMsg, setToastMsg] = useState('');
  const [heartsList, setHeartsList] = useState([]);
  const [confettiList, setConfettiList] = useState([]);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const spawnHearts = useCallback(() => {
    const batchId = Date.now() + Math.random();
    const batch = Array.from({ length: 12 }, (_, idx) => ({
      id: `${batchId}-${idx}`,
      left: 5 + Math.random() * 85,
      delay: Math.random() * 0.8,
    }));
    setHeartsList((prev) => [...prev, ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((h) => h.id));
      setHeartsList((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 3800);
    try {
      navigator.vibrate && navigator.vibrate([80, 60, 80]);
    } catch {
      // ignore vibration errors
    }
  }, []);

  const spawnConfetti = useCallback(() => {
    const batchId = Date.now() + Math.random();
    const batch = Array.from({ length: 28 }, (_, idx) => ({
      id: `${batchId}-${idx}`,
      left: 4 + Math.random() * 92,
      delay: Math.random() * 0.45,
      duration: 1.8 + Math.random() * 0.9,
      rot: Math.floor(Math.random() * 360),
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    }));
    setConfettiList((prev) => [...prev, ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((c) => c.id));
      setConfettiList((prev) => prev.filter((c) => !ids.has(c.id)));
    }, 3000);
  }, []);

  return (
    <FeedbackContext.Provider value={{ showToast, spawnHearts, spawnConfetti }}>
      {children}
      {toastMsg && (
        <div id="toast" role="status">
          {toastMsg}
        </div>
      )}
      <HeartsOverlay hearts={heartsList} />
      <ConfettiOverlay pieces={confettiList} />
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used within FeedbackProvider');
  return ctx;
}
