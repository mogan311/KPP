/**
 * KPP Silks - Secure Customer Authentication & OTP Client Engine
 * 
 * Production Security Rules:
 * - NO client-side OTP generation.
 * - NO hardcoded MSG91 credentials or template IDs in browser files.
 * - NO hardcoded bypass codes (e.g. '123456') or on-screen OTP printing.
 * - All OTP generation, rate limiting, and carrier dispatch happen strictly server-side
 *   via /api/send-otp and /api/verify-otp.
 */

(function(window) {
  'use strict';

  // -------------------------------------------------------------
  // Customer Session Management
  // -------------------------------------------------------------
  const SESSION_KEY = 'kpp-active-customer';
  const TOKEN_KEY = 'kpp_auth_token';

  function getActiveCustomer() {
    try {
      const data = localStorage.getItem(SESSION_KEY);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return null;
    }
  }

  function setActiveCustomer(customerData) {
    if (!customerData) return null;
    try {
      const existing = getActiveCustomer() || {};
      const merged = Object.assign({}, existing, customerData, {
        lastLoginAt: new Date().toISOString()
      });
      localStorage.setItem(SESSION_KEY, JSON.stringify(merged));
      if (customerData.token) {
        localStorage.setItem(TOKEN_KEY, customerData.token);
      }
      if (merged.phone) {
        localStorage.setItem('kpp-customer-' + merged.phone, JSON.stringify(merged));
      }
      window.dispatchEvent(new CustomEvent('kpp:customer-updated', { detail: merged }));
      return merged;
    } catch (e) {
      console.error('[KPP Auth] Failed to save active customer:', e);
      return customerData;
    }
  }

  function clearActiveCustomer() {
    try {
      const current = getActiveCustomer();
      if (current && current.token) {
        fetch('/api/logout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${current.token}`
          }
        }).catch(() => {});
      }
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new CustomEvent('kpp:customer-updated', { detail: null }));
    } catch (e) {}
  }

  // -------------------------------------------------------------
  // Server-Side OTP Dispatch & Verification
  // -------------------------------------------------------------
  async function sendKppOtp(phoneNumber) {
    const cleanPhone = String(phoneNumber || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      return {
        success: false,
        error: 'Please enter a valid 10-digit Indian mobile number.'
      };
    }

    try {
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        return {
          success: false,
          error: data.error || `Unable to send OTP (HTTP ${res.status}). Please try again.`
        };
      }

      return {
        success: true,
        phone: cleanPhone,
        message: data.message || `Verification code sent to +91 ${cleanPhone}.`,
        isRealSms: Boolean(data.isRealSms),
        cooldownSec: data.cooldownSec || 45
      };
    } catch (err) {
      return {
        success: false,
        error: 'Unable to connect to authentication gateway. Please check your connection.'
      };
    }
  }

  async function verifyKppOtp(phoneNumber, otpCode, profileDetails = {}) {
    const cleanPhone = String(phoneNumber || '').replace(/\D/g, '').slice(-10);
    const cleanOtp = String(otpCode || '').trim();

    if (cleanPhone.length !== 10) {
      return { success: false, error: 'Invalid phone number.' };
    }
    if (cleanOtp.length !== 6 || !/^\d{6}$/.test(cleanOtp)) {
      return { success: false, error: 'Please enter a valid 6-digit verification code.' };
    }

    try {
      const res = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          otp: cleanOtp,
          fullName: profileDetails.fullName || '',
          deliveryAddress: profileDetails.deliveryAddress || null
        })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        return {
          success: false,
          error: data.error || 'Verification failed. Please check the code and try again.',
          attemptsRemaining: data.attemptsRemaining
        };
      }

      if (data.success && data.user) {
        setActiveCustomer({
          ...data.user,
          token: data.sessionToken
        });
      }

      return {
        success: true,
        phone: cleanPhone,
        user: data.user,
        sessionToken: data.sessionToken,
        isProfileComplete: Boolean(data.isProfileComplete),
        requiresProfileCompletion: Boolean(data.requiresProfileCompletion)
      };
    } catch (err) {
      return {
        success: false,
        error: 'Authentication failed. Please check your connection and try again.'
      };
    }
  }

  // -------------------------------------------------------------
  // Profile Fetch and Save via Server API
  // -------------------------------------------------------------
  async function fetchCustomerProfile() {
    const customer = getActiveCustomer();
    if (!customer || !customer.phone) return null;

    try {
      const token = localStorage.getItem(TOKEN_KEY) || customer.token || '';
      const res = await fetch(`/api/customer-profile?phone=${encodeURIComponent(customer.phone)}`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.profile) {
          return setActiveCustomer(data.profile);
        }
      }
    } catch (e) {}
    return customer;
  }

  async function updateCustomerProfile(profileUpdate) {
    const customer = getActiveCustomer();
    if (!customer || !customer.phone) {
      return { success: false, error: 'No active session found.' };
    }

    try {
      const token = localStorage.getItem(TOKEN_KEY) || customer.token || '';
      const res = await fetch('/api/customer-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          phone: customer.phone,
          profile: profileUpdate
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const saved = setActiveCustomer(data.profile || profileUpdate);
        return { success: true, profile: saved };
      }
      return { success: false, error: data.error || 'Failed to update profile.' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // -------------------------------------------------------------
  // Global API Exposure
  // -------------------------------------------------------------
  window.sendKppOtp = sendKppOtp;
  window.verifyKppOtp = verifyKppOtp;
  window.setActiveCustomer = setActiveCustomer;
  window.clearActiveCustomer = clearActiveCustomer;
  window.KPPCustomer = {
    getActive: getActiveCustomer,
    setActive: setActiveCustomer,
    clear: clearActiveCustomer,
    fetchProfile: fetchCustomerProfile,
    updateProfile: updateCustomerProfile
  };

})(window);
