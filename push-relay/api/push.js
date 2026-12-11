import admin from 'firebase-admin';

if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  if (raw) {
    const serviceAccount = JSON.parse(raw);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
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
  if (!admin.apps.length) {
    return res.status(500).json({ error: 'Push relay not configured' });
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
