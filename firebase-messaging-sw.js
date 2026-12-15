/* ব্যাকগ্রাউন্ডে (ব্রাউজার বন্ধ থাকলেও) নোটিফিকেশন গ্রহণ করে — সাইটের রুট ফোল্ডারে থাকতে হবে */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBHVPqkTuuCimLonuTxLZQK8unY4WRhzdk",
  authDomain: "kandapara-nn-secondary-school.firebaseapp.com",
  databaseURL: "https://kandapara-nn-secondary-school-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "kandapara-nn-secondary-school",
  storageBucket: "kandapara-nn-secondary-school.firebasestorage.app",
  messagingSenderId: "198770100175",
  appId: "1:198770100175:web:f4713f76484650566534ba"
});

// notification পেলোড থাকলে ব্রাউজার নিজেই দেখায় ও ক্লিকে লিংক খোলে
firebase.messaging();
