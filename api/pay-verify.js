// উদ্যোক্তা পে থেকে ফেরত (GET redirect) ও webhook (POST) — দুটোতেই সার্ভার নিজে verify করে
const { db, BASE, SITE, upHeaders, getFee } = require('./_fb');

module.exports = async (req, res) => {
  const inv = String((req.query && req.query.invoice_id) || (req.body && req.body.invoice_id) || '');
  let st = 'fail';
  if (/^[A-Za-z0-9_-]{6,64}$/.test(inv)) {
    try {
      const r = await fetch(BASE + '/api/verify-payment', { method: 'POST', headers: upHeaders(), body: JSON.stringify({ invoice_id: inv }) });
      const j = await r.json().catch(() => ({}));
      const md = typeof j.metadata === 'string' ? JSON.parse(j.metadata || '{}') : (j.metadata || {});
      if (j.status === 'PENDING') st = 'pending';
      if (j.status === 'COMPLETED' && /^[a-f0-9]{64}$/.test(md.pk || '')) {
        const m = (await db.ref('publicAdmitCards/' + md.pk).once('value')).val();
        const amount = Number(j.amount) || 0;
        if (m && m.ck === md.ck && amount >= await getFee(db, m.exam, m.classKey)) {
          const at = Date.now(), trx = j.transaction_id || '';
          await db.ref().update({
            ['examFeePayments/' + inv]: { invoice_id: inv, amount, trx, method: j.payment_method || '', sender: j.sender_number || '', at, ck: m.ck, name: m.name || '', roll: m.roll || '', exam: m.exam, classKey: m.classKey, session: m.session || '' },
            ['admitCards/' + m.ck + '/feePaid']: { method: 'bkash', invoice_id: inv, amount, trx, at },
            ['publicAdmitCards/' + md.pk + '/paid']: true,
          });
          st = 'done';
        }
      }
    } catch (e) { console.error(e); st = 'pending'; }
  }
  if (req.method === 'GET') { res.statusCode = 302; res.setHeader('Location', SITE + '/?admitPay=' + st); return res.end(); }
  res.json({ ok: st === 'done' });
};
