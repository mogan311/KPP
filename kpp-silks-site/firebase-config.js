/**
 * KPP Silks - Firebase Configuration & Initialization
 * Real SMS OTP Verification via Firebase Phone Authentication
 */
window.KPP_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBUACF2uSia11xMoYajawraq2RMvV2vLcA",
  authDomain: "kpp-silks-a739a.firebaseapp.com",
  projectId: "kpp-silks-a739a",
  storageBucket: "kpp-silks-a739a.firebasestorage.app",
  messagingSenderId: "678572954543",
  appId: "1:678572954543:web:63d69e80f763cfda91155a",
  measurementId: "G-8QGX4GWCNG"
};

// Initialize Firebase if SDK is loaded
if (typeof firebase !== 'undefined' && firebase.initializeApp) {
  if (!firebase.apps.length) {
    try {
      firebase.initializeApp(window.KPP_FIREBASE_CONFIG);
      console.log('KPP Silks: Firebase Phone Auth Initialized.');
    } catch (e) {
      console.warn('Firebase init warning:', e);
    }
  }
}
