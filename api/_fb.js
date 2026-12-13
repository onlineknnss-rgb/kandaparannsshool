// Firebase Admin (সার্ভার) — Vercel Environment Variables থেকে গোপন তথ্য নেয়
const admin = require('firebase-admin');
const crypto = require('crypto');
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
    databaseURL: process.env.FIREBASE_DB_URL,
  });
}
const db = admin.database();
const BASE = String(process.env.UDDOKTAPAY_BASE_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');   // শেষে /api থাকলেও চলবে
const SITE = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const upHeaders = () => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'RT-UDDOKTAPAY-API-KEY': process.env.UDDOKTAPAY_API_KEY });
const en = t => String(t == null ? '' : t).replace(/[০-৯]/g, c => '০১২৩৪৫৬৭৮৯'.indexOf(c));
const normPhone = p => { const d = en(p).replace(/\D/g, ''); return d.length >= 11 ? d.slice(-11) : d; };
const normRoll = r => en(r).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
const safeKey = s => String(s).trim().replace(/[.$#\[\]\/\s]+/g, '_');
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const SEC = { c6: true, c7: true };   // যে শ্রেণিতে শাখা আছে
async function getCfg() {
  const [c, e] = await Promise.all([db.ref('feeSettings/config').once('value'), db.ref('feeSettings/examFees').once('value')]);
  const cfg = c.val() || {}; cfg.examFees = e.val() || {};
  cfg.session = String(cfg.session || new Date().getFullYear());
  return cfg;
}
module.exports = { db, BASE, SITE, upHeaders, en, normPhone, normRoll, safeKey, sha, SEC, getCfg };
