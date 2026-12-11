// পরীক্ষার ফি পেমেন্ট শুরু: POST { pk } → উদ্যোক্তা পে পেমেন্ট লিংক
const { db, BASE, SITE, upHeaders, getFee } = require('./_fb');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const pk = String((req.body || {}).pk || '');
  if (!/^[a-f0-9]{64}$/.test(pk)) return res.status(400).json({ ok: false, msg: 'ভুল অনুরোধ' });
  try {
    const m = (await db.ref('publicAdmitCards/' + pk).once('value')).val();
    if (!m) return res.status(404).json({ ok: false, msg: 'প্রবেশপত্র পাওয়া যায়নি' });
    if (m.paid) return res.json({ ok: true, paid: true });
    const fee = await getFee(db, m.exam, m.classKey);   // ফি সবসময় সার্ভার ঠিক করে, ব্রাউজার নয়
    if (fee <= 0) { await db.ref('publicAdmitCards/' + pk + '/paid').set(true); return res.json({ ok: true, paid: true }); }

    const r = await fetch(BASE + '/api/checkout-v2', {
      method: 'POST', headers: upHeaders(),
      body: JSON.stringify({
        full_name: m.name || 'Student',
        email: process.env.PAY_EMAIL || 'student@example.com',
        amount: String(fee),
        metadata: { pk, ck: m.ck, roll: m.roll, exam: m.exam },
        redirect_url: SITE + '/api/pay-verify',
        return_type: 'GET',
        cancel_url: SITE + '/?admitPay=cancel',
        webhook_url: SITE + '/api/pay-verify',
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.payment_url) return res.status(502).json({ ok: false, msg: j.message || 'পেমেন্ট শুরু করা যায়নি' });
    res.json({ ok: true, url: j.payment_url, fee });
  } catch (e) { console.error(e); res.status(500).json({ ok: false, msg: 'সার্ভারে সমস্যা' }); }
};
