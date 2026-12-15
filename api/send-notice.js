// অ্যাডমিন নতুন নোটিশ প্রকাশ করলে সব সাবস্ক্রাইবারকে পুশ নোটিফিকেশন পাঠায়
// Firebase Admin চালু করা আছে ./_fb.js-এ (FIREBASE_SERVICE_ACCOUNT, FIREBASE_DB_URL)
const { db } = require('./_fb');
const admin = require('firebase-admin');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const { idToken, title, body } = req.body || {};
    if (!idToken || !title) return res.status(400).json({ error: 'missing fields' });
    const dec = await admin.auth().verifyIdToken(idToken);
    // শুধু /admins-এ থাকা অ্যাডমিন (ডাটাবেস রুলসের মতোই)
    if ((await db.ref('admins/' + dec.uid).once('value')).val() !== true) return res.status(403).json({ error: 'not admin' });

    const snap = await db.ref('pushTokens').once('value');
    const tokens = Object.keys(snap.val() || {});
    if (!tokens.length) return res.json({ sent: 0 });

    let sent = 0;
    const dead = [];
    for (let i = 0; i < tokens.length; i += 500) {
      const chunk = tokens.slice(i, i + 500);
      const r = await admin.messaging().sendEachForMulticast({
        tokens: chunk,
        notification: { title: 'নতুন নোটিশ: ' + String(title).slice(0, 100), body: String(body || '').slice(0, 140) },
        webpush: { fcmOptions: { link: 'https://knnss.vercel.app/#notices' } }
      });
      sent += r.successCount;
      r.responses.forEach((x, j) => {
        const c = x.error && x.error.code;
        if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token') dead.push(chunk[j]);
      });
    }
    await Promise.all(dead.map(t => db.ref('pushTokens/' + t).remove()));
    res.json({ sent, removed: dead.length });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'failed' });
  }
};
