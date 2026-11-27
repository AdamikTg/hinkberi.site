/* PostHog: only explicit public-site events, after separate visitor consent.
   Never identify bonus customers or read form values/account storage. */
(function () {
  'use strict';
  var active = false, loading = false, ready = false;
  var TOKEN = 'phc_mGBc2vqamcpUTgxgUXQbf6QHM9F3qvR2eVr7dS4MFVRA';
  function allowed() {
    return active && navigator.doNotTrack !== '1';
  }
  function cleanUrl(value) {
    try { var u = new URL(value, location.origin); return u.origin + u.pathname; }
    catch (_) { return ''; }
  }
  function send(name, props) {
    if (ready && allowed()) window.posthog.capture(name, props || {});
  }
  function start() {
    if (!allowed() || ready || loading) return;
    loading = true;
    // Official async queue structure; SDK drains _i after the script loads.
    var ph = window.posthog = window.posthog || [];
    ph._i = ph._i || [];
    ph.people = ph.people || [];
    ph.__SV = 1;
    ['capture', 'opt_in_capturing', 'opt_out_capturing'].forEach(function (method) {
      ph[method] = function () { ph.push([method].concat([].slice.call(arguments))); };
    });
    ph._i.push([TOKEN, {
      api_host: 'https://eu.i.posthog.com', ui_host: 'https://eu.posthog.com',
      defaults: '2026-08-30', persistence: 'memory', person_profiles: 'never',
      autocapture: false, capture_pageview: false, capture_pageleave: false,
      capture_dead_clicks: false, rageclick: false,
      disable_session_recording: true, disable_surveys: true,
      advanced_disable_flags: true, respect_dnt: true,
      ip: false, save_referrer: false, save_campaign_params: false,
      before_send: function (event) {
        if (!allowed()) return null;
        var p = event.properties || {};
        ['$current_url', '$referrer', '$initial_current_url', '$initial_referrer'].forEach(function (k) {
          if (p[k]) p[k] = cleanUrl(p[k]);
        });
        delete p.$set; delete p.$set_once;
        return event;
      },
      loaded: function (sdk) {
        ready = true; loading = false;
        if (allowed()) { sdk.opt_in_capturing(); send('$pageview', { $current_url: cleanUrl(location.href) }); }
        else sdk.opt_out_capturing();
      }
    }, 'posthog']);
    var script = document.createElement('script');
    script.async = true; script.crossOrigin = 'anonymous';
    script.src = 'https://eu-assets.i.posthog.com/static/array.js';
    script.onerror = function () { loading = false; };
    document.head.appendChild(script);
  }
  window.HBAnalyticsConsent = function (consent) {
    var previous = active;
    active = !!consent;
    if (!active && ready) window.posthog.opt_out_capturing();
    else if (active && ready && !previous && allowed()) {
      window.posthog.opt_in_capturing(); send('$pageview', { $current_url: cleanUrl(location.href) });
    } else start();
  };
  // Track an allowlist of controls, without harvesting arbitrary text or values.
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('a,button');
    if (!t || t.closest('.acc-overlay, .acc-dialog, [data-consent-settings], .hb-consent')) return;
    var auth = t.getAttribute('data-auth'), href = t.getAttribute('href') || '';
    if (auth && /^(login|register|me|banner)$/.test(auth)) send('bonus_opened', { action: auth });
    else if (t.hasAttribute('data-burger')) send('navigation_opened');
    else if (t.hasAttribute('data-rail')) send('menu_scrolled', { direction: t.getAttribute('data-rail') === '1' ? 'next' : 'previous' });
    else if (t.matches('.opt[data-price]') && t.closest('[data-item]')) {
      var item = t.closest('[data-item]').querySelector('.card-name');
      send('menu_option_selected', { item: item ? item.textContent.trim() : '', option: t.textContent.trim() });
    }
    else if (/^https:\/\/yandex\.ru\/maps\//.test(href)) send('maps_clicked');
    else if (href.charAt(0) === '#') {
      var section = href.slice(1);
      try { section = decodeURIComponent(section); } catch (_) {}
      if (document.getElementById(section)) send('section_clicked', { section: section });
    }
  });
  var scrollStep = 0, queued = false;
  window.addEventListener('scroll', function () {
    if (queued || !allowed() || !ready) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var distance = document.documentElement.scrollHeight - innerHeight;
      var step = distance > 0 ? Math.min(4, Math.floor(scrollY / distance * 4)) : 0;
      if (step > scrollStep) { scrollStep = step; send('scroll_depth', { percent: step * 25 }); }
    });
  }, { passive: true });
})();
