(() => {
  const modal = document.getElementById('authModal');
  if (!modal) return;

  const $ = s => modal.querySelector(s);
  const steps = ['#authPhoneForm', '#authPhoneOtpForm', '#authEmailForm', '#authEmailOtpForm', '#authNameForm'];
  let phone = '', email = '', verifiedUser = null;

  const allowedReturn = value => /^(index|collection|product|checkout|orders)\.html(?:\?[^#]*)?(?:#.*)?$/.test(String(value || '')) ? String(value) : '';

  function status(text) { $('#authStatus').textContent = text || ''; }
  function showStep(step, title, intro) {
    steps.forEach(id => $(id)?.classList.toggle('hide', id !== step));
    if (title && $('#authTitle')) $('#authTitle').textContent = title;
    if (intro && $('#authIntro')) $('#authIntro').textContent = intro;
    status('');
  }

  function open() {
    showStep('#authPhoneForm', 'Sign in with your mobile', 'We will send a one-time code to your phone. Your number keeps your orders and delivery details together.');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('auth-open');
    setTimeout(() => $('#authPhone')?.focus(), 80);
  }

  function close() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('auth-open');
  }

  function pending() {
    try { return JSON.parse(localStorage.getItem('kpp-pending-shopping') || 'null'); } catch { return null; }
  }

  function destination() {
    const item = pending();
    if (item?.returnTo) {
      const safe = allowedReturn(item.returnTo);
      if (safe) return safe;
    }
    return allowedReturn(new URLSearchParams(location.search).get('next'));
  }

  function continueAfterAuth() {
    const item = pending(), target = destination();
    if (item?.action === 'add' || item?.action === 'wishlist' || item?.action === 'open-cart' || item?.action === 'open-wishlist') {
      const back = allowedReturn(item.returnTo);
      if (back) { location.replace(back); return; }
      localStorage.removeItem('kpp-pending-shopping');
      location.reload();
      return;
    }
    if (target) {
      localStorage.removeItem('kpp-pending-shopping');
      location.replace(target);
      return;
    }
    close();
    status('You are signed in. Your KPP account is ready.');
  }

  function phoneNumber() {
    const option = $('#authCountry').selectedOptions[0], prefix = $('#authCountry').value, expected = Number(option.dataset.length || 10);
    let local = $('#authPhone').value.replace(/\D/g, '').replace(/^0+/, ''), digits = prefix.slice(1);
    if (local.startsWith(digits) && local.length > expected) local = local.slice(digits.length);
    if (local.length !== expected) throw new Error('Enter the ' + expected + '-digit mobile number for ' + option.textContent.trim() + ', without the country prefix.');
    return prefix + local;
  }

  async function sendPhoneCode() {
    try {
      if (location.protocol === 'file:') throw new Error('Open the KPP site using HTTPS or localhost to sign in with live SMS.');
      phone = phoneNumber();
      status('Sending a verification code...');
      if (typeof window.sendKppOtp === 'function') {
        const res = await window.sendKppOtp(phone);
        if (!res.success) throw new Error(res.error || 'Could not send verification code.');
      } else {
        const r = await fetch('/api/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.success) throw new Error(data.error || 'Could not send verification code.');
      }
      showStep('#authPhoneOtpForm', 'Verify your mobile', 'Enter the 6-digit code sent to ' + phone + '.');
      $('#authPhoneOtpForm [name=token]')?.focus();
    } catch (error) {
      status(error.message || 'Could not send verification code. Please try again.');
    }
  }

  $('#authPhoneForm')?.addEventListener('submit', e => { e.preventDefault(); sendPhoneCode(); });
  if ($('#authResendPhone')) $('#authResendPhone').onclick = sendPhoneCode;

  $('#authPhoneOtpForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      status('Checking your mobile code...');
      const token = new FormData(e.currentTarget).get('token');
      if (typeof window.verifyKppOtp === 'function') {
        const res = await window.verifyKppOtp(phone, token);
        if (!res.success) throw new Error(res.error || 'Verification failed.');
        verifiedUser = res.user;
      } else {
        const r = await fetch('/api/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, otp: token })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.success) throw new Error(data.error || 'Verification failed.');
        verifiedUser = data.user;
      }
      continueAfterAuth();
    } catch (error) {
      status(error.message || 'That code could not be verified. Please check and try again.');
    }
  });

  modal.querySelectorAll('[data-auth-close]').forEach(button => button.addEventListener('click', close));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) close();
  });

  document.querySelectorAll('[data-account-link]').forEach(link => link.addEventListener('click', async e => {
    e.preventDefault();
    const active = window.KPPCustomer ? window.KPPCustomer.getActive() : null;
    if (active && active.phone) { location.href = 'orders.html'; return; }
    open();
  }));

  const params = new URLSearchParams(location.search);
  if (params.get('login') === '1') {
    params.delete('login');
    const cleanUrl = location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash;
    history.replaceState(history.state, '', cleanUrl);
    open();
  }
})();
