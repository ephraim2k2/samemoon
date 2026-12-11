import admin from 'firebase-admin';

function parseServiceAccount(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    try {
      const unwrapped = JSON.parse(s);
      if (typeof unwrapped === 'string') s = unwrapped.trim();
    } catch {
      s = s.slice(1, -1).trim();
    }
  }
  try {
    return JSON.parse(s);
  } catch {
    return JSON.parse(s.replace(/\r?\n/g, ' '));
  }
}

function ensureAdmin() {
  if (admin.apps.length) return { ok: true };
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  if (!raw) return { ok: false, reason: 'missing-env' };
  try {
    const serviceAccount = parseServiceAccount(raw);
    if (typeof serviceAccount?.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    return { ok: true };
  } catch (err) {
    console.error('Firebase Admin init error:', err);
    return { ok: false, reason: 'invalid-json' };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const init = ensureAdmin();
  if (!init.ok) {
    return res.status(500).json({ error: `Push relay not configured (${init.reason})` });
  }

  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!idToken) {
    return res.status(401).json({ error: 'Missing auth token' });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    const { targetUid, title, body, data } = req.body || {};
    if (!targetUid || typeof targetUid !== 'string' || targetUid === decoded.uid) {
      return res.status(400).json({ error: 'Invalid targetUid' });
    }

    const userSnap = await admin.firestore().doc(`users/${targetUid}`).get();
    const fcmToken = userSnap.exists ? userSnap.data()?.fcmToken : '';
    if (!fcmToken) {
      return res.status(200).json({ ok: true, skipped: 'no-token' });
    }

    const stringData = {};
    if (data && typeof data === 'object') {
      for (const [k, v] of Object.entries(data)) {
        if (v !== undefined && v !== null) stringData[k] = String(v);
      }
    }

    await admin.messaging().send({
      token: fcmToken,
      notification: {
        title: String(title || 'Same Moon').slice(0, 80),
        body: String(body || 'New activity').slice(0, 180),
      },
      data: stringData,
      android: {
        priority: 'high',
        notification: {
          channelId: 'samemoon_alerts',
          sound: 'default',
        },
      },
    });

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Push relay error:', err);
    return res.status(500).json({ error: 'Failed to send push' });
  }
}
