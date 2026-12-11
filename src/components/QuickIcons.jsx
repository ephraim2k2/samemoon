export function HeartIcon({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="qiHeart" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#ff7eb6" />
          <stop offset="100%" stopColor="#e5127a" />
        </linearGradient>
      </defs>
      <path
        d="M24 42.5l-3.1-2.8C11.4 31.1 5 25.3 5 17.9 5 12 9.6 7.5 15.4 7.5c3.3 0 6.5 1.6 8.6 4.1 2.1-2.5 5.3-4.1 8.6-4.1C38.4 7.5 43 12 43 17.9c0 7.4-6.4 13.2-15.9 21.8L24 42.5z"
        fill="url(#qiHeart)"
      />
      <ellipse cx="16" cy="15" rx="5" ry="3" fill="#ffffff" opacity="0.35" transform="rotate(-30 16 15)" />
    </svg>
  );
}

export function PadIcon({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="qiPad" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#9b6bff" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
      <path
        d="M14 12h20c5.2 0 8.2 3.6 9.6 10.4l1.8 9c.9 4.4-1.6 7.6-5.4 7.6-2.6 0-4-1.2-5.6-3.4-1.2-1.7-2.2-2.6-4.4-2.6H18c-2.2 0-3.2.9-4.4 2.6C12 38.800 10.600 40 8 40c-3.800 0-6.300-3.200-5.400-7.600l1.800-9C5.800 15.600 8.800 12 14 12z"
        fill="url(#qiPad)"
      />
      <path d="M15 20v6M12 23h6" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="32.500" cy="21.500" r="1.900" fill="#ffffff" />
      <circle cx="36.500" cy="25.500" r="1.900" fill="#ffffff" />
      <ellipse cx="17" cy="15.500" rx="6" ry="2" fill="#ffffff" opacity="0.28" />
    </svg>
  );
}

export function ChatBubbleIcon({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="qiChatA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7c83ff" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient id="qiChatB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a5b4fc" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <path
        d="M28 18h10c3.300 0 6 2.700 6 6v6c0 3.300-2.700 6-6 6h-1v5l-6-5h-3c-3.300 0-6-2.700-6-6v-6c0-3.300 2.700-6 6-6z"
        fill="url(#qiChatB)"
      />
      <path
        d="M10 6h20c3.900 0 7 3.100 7 7v8c0 3.900-3.100 7-7 7H19l-8 6.500V28h-1c-3.900 0-7-3.100-7-7v-8c0-3.900 3.100-7 7-7z"
        fill="url(#qiChatA)"
      />
      <path d="M11 13.500h16M11 19h10" stroke="#ffffff" strokeWidth="2.600" strokeLinecap="round" />
    </svg>
  );
}

export function PeopleIcon({ size = 44 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="qiPeople" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#ff9a4a" />
          <stop offset="100%" stopColor="#ef4a1c" />
        </linearGradient>
      </defs>
      <circle cx="31.500" cy="16" r="7" fill="url(#qiPeople)" opacity="0.88" />
      <path d="M31.500 27c7 0 12.500 3.800 12.500 9.500V39H27.500v-2.500c0-3.600-1.200-6.600-3.300-8.800 2.200-.5 4.500-.7 7.300-.7z" fill="url(#qiPeople)" opacity="0.88" />
      <circle cx="17.500" cy="17" r="7.500" fill="url(#qiPeople)" />
      <path d="M17.500 29C26 29 32 33.300 32 39.500V42H3v-2.500C3 33.300 9 29 17.500 29z" fill="url(#qiPeople)" />
    </svg>
  );
}
