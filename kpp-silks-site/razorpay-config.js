// =============================================================
// KPP Silks — Razorpay Payment Gateway Configuration
// =============================================================
// 🔑 HOW TO GET YOUR KEY:
//   1. Login to https://dashboard.razorpay.com
//   2. Go to Settings → API Keys → Generate Test Key (or Live Key)
//   3. Copy the Key ID (starts with rzp_test_ or rzp_live_)
//   4. Replace REPLACE_WITH_YOUR_RAZORPAY_KEY_ID below
//
// ⚠️  NEVER put your Key Secret here — Key ID only!
// =============================================================

window.KPP_RAZORPAY_KEY = 'rzp_test_REPLACE_WITH_YOUR_RAZORPAY_KEY_ID';

// Business details used for Razorpay checkout
window.KPP_RAZORPAY_CONFIG = {
  name: 'KPP Silks',
  description: 'Silk Mark Certified Pure Handloom Sarees',
  currency: 'INR',
  theme: '#541e29',
  image: '', // Add URL to your logo image if available
  support_phone: '8778725741',
  support_email: 'kppsilks@gmail.com'
};
