/* push.js — মূল সাইটে "নোটিফিকেশন চালু করুন" বাটন ও টোকেন সংরক্ষণ */
(function () {
  // Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Key pair
  const VAPID_KEY = 'BBUTJsx7DYHER2rnTWflHP0u5c3I5YXUEDNkihbwm-zEeO9au7aX78VncbOoT57AXraTtRSURXKylUiCSYA-McY';

  if (!('Notification' in window) || !('serviceWorker' in navigator) || typeof firebase === 'undefined' || !firebase.messaging) return;
  if (!firebase.messaging.isSupported || !firebase.messaging.isSupported()) return;

  const messaging = firebase.messaging();
  let btn;

  function saveToken(token) {
    // 'site' নোডের বাইরে রাখা হয়েছে, কারণ অ্যাডমিন সেভ করলে 'site' পুরোটা ওভাররাইট হয়
    return firebase.database().ref('pushTokens/' + token).set(firebase.database.ServerValue.TIMESTAMP);
  }

  async function subscribe() {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { alert('নোটিফিকেশনের অনুমতি দেওয়া হয়নি। ব্রাউজারের সেটিংস থেকে অনুমতি দিন।'); return; }
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const token = await messaging.getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (token) { await saveToken(token); if (btn) btn.remove(); alert('ধন্যবাদ! নতুন নোটিশ এলে আপনি জানতে পারবেন।'); }
  }

  function showButton() {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '🔔 নোটিশ আপডেট পান';
    btn.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:40;padding:10px 16px;border-radius:999px;border:0;background:#15803d;color:#fff;font-weight:700;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
    btn.onclick = () => subscribe().catch(e => { console.error(e); alert('নোটিফিকেশন চালু করা যায়নি, একটু পরে আবার চেষ্টা করুন।'); });
    document.body.appendChild(btn);
  }

  if (Notification.permission === 'granted') {
    // আগে অনুমতি দেওয়া থাকলে চুপচাপ টোকেন নবায়ন
    navigator.serviceWorker.register('/firebase-messaging-sw.js')
      .then(reg => messaging.getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg }))
      .then(t => t && saveToken(t)).catch(() => {});
  } else if (Notification.permission === 'default') {
    window.addEventListener('load', () => setTimeout(showButton, 2500));
  }

  // সাইট খোলা থাকা অবস্থায় নোটিশ এলে
  messaging.onMessage(p => {
    const n = p.notification || {};
    new Notification(n.title || 'নতুন নোটিশ', { body: n.body || '', icon: n.icon });
  });
})();
