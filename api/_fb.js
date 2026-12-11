// Firebase Admin (সার্ভার) — Vercel Environment Variables থেকে গোপন তথ্য নেয়
const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
    databaseURL: process.env.FIREBASE_DB_URL,
  });
}
const BASE = String(process.env.UDDOKTAPAY_BASE_URL || '').replace(/\/+$/, '');
const SITE = String(process.env.SITE_URL || '').replace(/\/+$/, '');
const upHeaders = () => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'RT-UDDOKTAPAY-API-KEY': process.env.UDDOKTAPAY_API_KEY });
const getFee = async (db, exam, ck) => Number((await db.ref('site/examFees').child(exam).child(ck).once('value')).val()) || 0;
module.exports = { db: admin.database(), BASE, SITE, upHeaders, getFee };
