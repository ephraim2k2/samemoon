import mqtt from 'mqtt';
import { newCode, validRecord } from './helpers';

const enc = new TextEncoder();
const dec = new TextDecoder();

const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

function getBrokers() {
  return (typeof window !== 'undefined' && window.SAMEMOON_BROKERS) || DEFAULT_BROKERS;
}

export async function keys(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('same-moon-v1'), iterations: 150000 },
      base,
      384,
    ),
  );
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const topic =
    'samemoon/v1/' +
    Array.from(bits.slice(32), (b) => b.toString(16).padStart(2, '0')).join('');
  return { key, topic };
}

export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))),
  );
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

export async function open(key, buf) {
  try {
    const u = new Uint8Array(buf);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
    return JSON.parse(dec.decode(pt));
  } catch {
    return null;
  }
}

// Connects to two public relays at once. Either one is enough.
export async function connect(code, onMessage, onChange) {
  const { key, topic } = await keys(code);
  const clients = getBrokers().map((url) => {
    const c = mqtt.connect(url, {
      reconnectPeriod: 3000,
      connectTimeout: 10000,
      clean: true,
      clientId: 'sm_' + newCode(),
    });
    c.on('connect', () => {
      c.subscribe(topic + '/#', { qos: 1 }, () => onChange(c));
    });
    c.on('close', () => onChange(null));
    c.on('error', () => {});
    c.on('message', async (t, payload) => {
      const data = await open(key, payload);
      if (data) onMessage(t.slice(topic.length + 1), data);
    });
    return c;
  });

  return {
    up: () => clients.some((c) => c.connected),
    async send(sub, obj, retain) {
      const body = await seal(key, obj);
      clients.forEach((c) => c.connected && c.publish(topic + '/' + sub, body, { qos: 1, retain }));
    },
    end: () => clients.forEach((c) => c.end(true)),
  };
}

// Look for existing players before choosing a seat.
export async function lookup(code) {
  const found = {};
  let up;
  const upNow = new Promise((r) => {
    up = r;
  });
  const link = await connect(
    code,
    (sub, data) => {
      const [kind, role] = sub.split('/');
      if (kind === 'state' && validRecord(data) && (!found[role] || data.rev > found[role].rev)) {
        found[role] = data;
      }
    },
    (c) => c && up(true),
  );
  const ok = await Promise.race([upNow, new Promise((r) => setTimeout(() => r(false), 12000))]);
  if (ok) await new Promise((r) => setTimeout(r, 2000));
  link.end();
  return ok ? found : null;
}
