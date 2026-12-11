import { formatPlaceTime } from '../lib/helpers';

function getDayPhaseLabel(rec, now) {
  if (!rec) return '';
  try {
    const hour = Number(
      new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hour12: false,
        timeZone: rec.tz,
      }).format(now),
    );
    return hour >= 6 && hour < 19 ? '☀️' : '🌙';
  } catch {
    return '';
  }
}

export function SkyBar({ me, them, now, connectedOnline }) {
  const myPlace = formatPlaceTime(me, now);
  const theirPlace = formatPlaceTime(them, now);
  const myPhase = getDayPhaseLabel(me, now);
  const theirPhase = getDayPhaseLabel(them, now);

  return (
    <div className="skybar-card">
      <div className="skybar">
        <div className="place me">
          <b>{me.name}</b>
          <div className="time">{myPlace.time}</div>
          <div className="small dim meta">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
            </svg>
            <span>{myPlace.city}</span>
            {myPhase && <span aria-hidden="true">{myPhase}</span>}
          </div>
        </div>

        <svg className="arc" viewBox="0 0 108 64" aria-hidden="true">
          <defs>
            <linearGradient id="skyHeartGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f9a8d4" />
              <stop offset="100%" stopColor="#c084fc" />
            </linearGradient>
          </defs>
          <ellipse
            cx="54"
            cy="34"
            rx="38"
            ry="13"
            transform="rotate(-14 54 34)"
            fill="none"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.2"
          />
          <circle cx="24" cy="24" r="1.5" fill="#ffffff" fillOpacity="0.8" />
          <circle cx="84" cy="22" r="1.5" fill="#f9a8d4" fillOpacity="0.9" />
          <circle cx="76" cy="48" r="1.2" fill="#ffffff" fillOpacity="0.7" />
          <path
            d="M54 47.5l-1.9-1.7C45.3 39.6 41 35.7 41 30.8c0-3.9 3-6.8 6.8-6.8 2.2 0 4.3 1 5.7 2.7 1.4-1.7 3.5-2.7 5.7-2.7 3.8 0 6.8 2.9 6.8 6.8 0 4.9-4.3 8.8-11.1 15l-1.9 1.7z"
            fill="url(#skyHeartGrad)"
          />
          {connectedOnline && <circle cx="54" cy="14" r="2.5" fill="#7ee8d8" />}
        </svg>

        <div className="place them">
          <b>{them ? them.name : 'Your person'}</b>
          <div className="time">{theirPlace.time}</div>
          <div className="small dim meta">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
            </svg>
            <span>{theirPlace.city}</span>
            {theirPhase && <span aria-hidden="true">{theirPhase}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
