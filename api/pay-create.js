// ফি পরিশোধ: POST { type, ck, section, roll, phone, exam|months|item, step:'check'|'pay', src }
// শিক্ষার্থীকে সার্ভার নিজে ডাটাবেসে মিলিয়ে নেয় (শ্রেণি+শাখা+রোল+মোবাইল), ফি-ও সার্ভার ঠিক করে।
const { db, BASE, SITE, upHeaders, normPhone, normRoll, safeKey, sha, SEC, getCfg } = require('./_fb');
const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const bad = (res, msg) => res.json({ ok: false, msg });

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const b = req.body || {};
  const type = String(b.type || ''), ck = String(b.ck || ''), exam = String(b.exam || '').trim();
  if (!['exam', 'salary', 'form', 'other'].includes(type) || !/^c(6|7|8|9|10)$/.test(ck)) return bad(res, 'ভুল অনুরোধ');
  try {
    const cfg = await getCfg(), sess = cfg.session;
    if (b.src === 'fees' && !(cfg.on || {})[type]) return bad(res, 'এই সেবা এখনো চালু হয়নি');
    const roll = normRoll(b.roll), phone = normPhone(b.phone), section = String(b.section || '');
    if (!roll || !/^01\d{9}$/.test(phone) || (SEC[ck] && !['ক', 'খ'].includes(section))) return bad(res, 'শ্রেণি, শাখা, রোল ও মোবাইল নম্বর সঠিকভাবে দিন');

    const all = (await db.ref('students/' + ck).once('value')).val() || {};
    const sid = Object.keys(all).find(id => { const r = all[id] || {}; return normRoll(r.roll) === roll && (!SEC[ck] || (r.section || '') === section) && normPhone(r.phone) === phone; });
    if (!sid) return bad(res, 'তথ্য মিলছে না। শ্রেণি, শাখা, রোল ও ভর্তির সময় দেওয়া মোবাইল নম্বর আবার দেখুন।');
    const st = all[sid];

    let items = [];
    if (type === 'exam') {
      const amt = Number(((cfg.examFees || {})[exam] || {})[ck]) || 0;
      if (!amt) return bad(res, 'এই পরীক্ষার ফি নির্ধারণ করা হয়নি');
      items = [{ key: safeKey('exam-' + exam + '-' + sess), label: exam + ' ফি', amount: amt }];
    } else if (type === 'salary') {
      const amt = Number((cfg.salary || {})[ck]) || 0;
      const ms = [...new Set((Array.isArray(b.months) ? b.months : []).map(Number))].filter(m => m >= 1 && m <= 12).sort((x, y) => x - y);
      if (!amt) return bad(res, 'এই শ্রেণির বেতন নির্ধারণ করা হয়নি');
      if (!ms.length) return bad(res, 'কমপক্ষে একটি মাস বাছাই করুন');
      items = ms.map(m => ({ key: 'salary-' + sess + '-' + String(m).padStart(2, '0'), label: MONTHS[m - 1] + ' ' + sess + ' বেতন', amount: amt }));
    } else if (type === 'form') {
      const amt = Number((cfg.form || {})[ck]) || 0;
      if (!amt) return bad(res, 'এই শ্রেণির ফরম পূরণ ফি নির্ধারণ করা হয়নি');
      items = [{ key: 'form-' + sess, label: 'ফরম পূরণ ফি', amount: amt }];
    } else {
      const id = String(b.item || ''), it = (cfg.other || {})[id];
      if (!it || !(Number(it.amount) > 0)) return bad(res, 'ফি বাছাই করুন');
      items = [{ key: safeKey('other-' + id + '-' + sess), label: it.name, amount: Number(it.amount) }];
    }

    const paid = (await db.ref('feePaid/' + ck + '/' + sid).once('value')).val() || {};
    const dup = items.filter(i => paid[i.key]);
    if (dup.length) return bad(res, 'ইতিমধ্যে পরিশোধ করা হয়েছে: ' + dup.map(i => i.label).join(', '));
    const total = items.reduce((s, i) => s + i.amount, 0);
    if (b.step !== 'pay') return res.json({ ok: true, name: st.name || '', roll: st.roll, section: st.section || '', items: items.map(i => ({ label: i.label, amount: i.amount })), total });

    const md = { type, ck, sid, keys: items.map(i => i.key), label: items.map(i => i.label).join(', '), total, roll: String(st.roll), name: st.name || '', sec: st.section || '', items: items.map(i => ({ l: i.label, a: i.amount })) };
    if (type === 'exam') md.pk = sha([ck, st.section || '', roll, exam, phone].join('|'));
    const r = await fetch(BASE + '/api/checkout-v2', {
      method: 'POST', headers: upHeaders(),
      body: JSON.stringify({
        full_name: st.name || 'Student', email: process.env.PAY_EMAIL || 'student@example.com', amount: String(total), metadata: md,
        redirect_url: SITE + '/api/pay-verify', return_type: 'GET', cancel_url: SITE + '/?feePay=cancel&t=' + type, webhook_url: SITE + '/api/pay-verify',
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.payment_url) return bad(res, j.message || 'পেমেন্ট শুরু করা যায়নি');
    res.json({ ok: true, url: j.payment_url });
  } catch (e) { console.error(e); res.status(500).json({ ok: false, msg: 'সার্ভারে সমস্যা, কিছুক্ষণ পরে আবার চেষ্টা করুন' }); }
};
