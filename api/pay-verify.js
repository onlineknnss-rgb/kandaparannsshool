// উদ্যোক্তা পে থেকে ফেরত (GET redirect) ও webhook (POST) — দুটোতেই সার্ভার নিজে verify করে
const { db, BASE, SITE, upHeaders } = require('./_fb');
const KEY = /^[A-Za-z0-9_\-\u0980-\u09FF]+$/;

module.exports = async (req, res) => {
  const inv = String((req.query && req.query.invoice_id) || (req.body && req.body.invoice_id) || '');
  let st = 'fail', t = '';
  if (/^[A-Za-z0-9_-]{6,64}$/.test(inv)) {
    try {
      const r = await fetch(BASE + '/api/verify-payment', { method: 'POST', headers: upHeaders(), body: JSON.stringify({ invoice_id: inv }) });
      const j = await r.json().catch(() => ({}));
      const md = typeof j.metadata === 'string' ? JSON.parse(j.metadata || '{}') : (j.metadata || {});
      t = md.type || '';
      if (j.status === 'PENDING') st = 'pending';
      const amount = Number(j.amount) || 0;
      if (j.status === 'COMPLETED' && md.type && Array.isArray(md.keys) && md.keys.length && /^c\d+$/.test(md.ck || '') && KEY.test(md.sid || '') && md.keys.every(k => KEY.test(k)) && amount >= Number(md.total)) {
        if (!(await db.ref('feePayments/' + inv).once('value')).exists()) {
          const at = Date.now(), trx = j.transaction_id || '', upd = {};
          upd['feePayments/' + inv] = { invoice_id: inv, type: md.type, label: md.label || '', amount, trx, method: j.payment_method || '', sender: j.sender_number || '', at, ck: md.ck, sid: md.sid, name: md.name || '', roll: md.roll || '' };
          // জনসাধারণের জন্য রশিদ (শুধু রশিদ নম্বর জানলেই পড়া যায়)
          const items = (Array.isArray(md.items) ? md.items : []).slice(0, 20).map(i => ({ l: String(i.l || '').slice(0, 120), a: Number(i.a) || 0 }));
          upd['feeReceipts/' + inv] = { no: inv, type: md.type, label: md.label || '', items, total: amount, trx, method: j.payment_method || '', at, ck: md.ck, name: md.name || '', roll: md.roll || '', sec: md.sec || '' };
          md.keys.forEach(k => { upd['feePaid/' + md.ck + '/' + md.sid + '/' + k] = inv; });
          if (md.type === 'exam' && /^[a-f0-9]{64}$/.test(md.pk || '')) {
            const m = (await db.ref('publicAdmitCards/' + md.pk).once('value')).val();
            if (m) { upd['publicAdmitCards/' + md.pk + '/paid'] = true; if (m.ck) upd['admitCards/' + m.ck + '/feePaid'] = { method: 'bkash', invoice_id: inv, amount, trx, at }; }
          }
          await db.ref().update(upd);
        }
        st = 'done';
      }
    } catch (e) { console.error(e); st = 'pending'; }
  }
  if (req.method === 'GET') { res.statusCode = 302; res.setHeader('Location', SITE + '/?feePay=' + st + '&t=' + encodeURIComponent(t) + (st === 'done' ? '&r=' + encodeURIComponent(inv) : '')); return res.end(); }
  res.json({ ok: st === 'done' });
};
