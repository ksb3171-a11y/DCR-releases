/* ============================================================================
   STRIX site — colour theme (single source). site_theme_devplan.md

   Loaded SYNCHRONOUSLY in <head> (the generated SEO:ANALYTICS block written by
   frontend/scripts/site/build-seo-head.mjs), before the stylesheets paint, so
   the first frame already has the right palette — no dark→light flash.

   Preference  localStorage 'strix-theme' = 'dark' | 'light' | 'system'
   Resolution  stored choice → (none / 'system') OS prefers-color-scheme → dark
   Output      <html data-theme="dark|light" data-theme-pref="dark|light|system">

   The switcher markup is injected by layout.js (#themeSelector); this file wires
   it. No innerHTML — labels are static markup with data-i18n keys
   (security_hardening_devplan.md §10).
   ============================================================================ */
(function () {
  'use strict';

  var KEY = 'strix-theme';
  var PREFS = ['dark', 'light', 'system'];
  var root = document.documentElement;
  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null; } catch (e) { mq = null; }

  function readPref() {
    var v = null;
    try { v = window.localStorage.getItem(KEY); } catch (e) { v = null; }
    return PREFS.indexOf(v) >= 0 ? v : 'system';
  }

  function resolve(pref) {
    if (pref === 'dark' || pref === 'light') return pref;
    return mq && mq.matches ? 'light' : 'dark';
  }

  function apply(pref, animate) {
    var theme = resolve(pref);
    if (!animate) root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-theme-pref', pref);
    syncUi(pref);
    if (!animate) {
      // Drop the no-transition guard after the new palette has painted.
      window.setTimeout(function () { root.classList.remove('theme-switching'); }, 60);
    }
    try { window.dispatchEvent(new CustomEvent('strix:themechange', { detail: { pref: pref, theme: theme } })); } catch (e) { /* old browser */ }
  }

  function setPref(pref) {
    if (PREFS.indexOf(pref) < 0) pref = 'system';
    try { window.localStorage.setItem(KEY, pref); } catch (e) { /* private mode: still applies for this page */ }
    apply(pref, false);
  }

  /* ── Switcher UI (markup from layout.js) ── */
  function syncUi(pref) {
    var sel = document.getElementById('themeSelector');
    if (!sel) return;
    var btn = document.getElementById('themeBtn');
    if (btn) btn.setAttribute('data-pref', pref);
    var opts = sel.querySelectorAll('.theme-option');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-theme-opt') === pref;
      opts[i].classList.toggle('active', on);
      opts[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  function wire() {
    var sel = document.getElementById('themeSelector');
    if (!sel || sel.getAttribute('data-wired') === '1') return;
    sel.setAttribute('data-wired', '1');
    var btn = document.getElementById('themeBtn');
    var dd = document.getElementById('themeDropdown');
    function close() { if (dd) dd.classList.remove('open'); if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } }
    if (btn && dd) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = !dd.classList.contains('open');
        dd.classList.toggle('open', open);
        btn.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        // Only one nav dropdown at a time.
        var ld = document.getElementById('langDropdown');
        if (open && ld) ld.classList.remove('open');
      });
      document.addEventListener('click', function (e) { if (!sel.contains(e.target)) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }
    var opts = sel.querySelectorAll('.theme-option');
    for (var i = 0; i < opts.length; i++) {
      opts[i].addEventListener('click', function (e) {
        e.stopPropagation();
        setPref(this.getAttribute('data-theme-opt'));
        close();
        if (btn) btn.focus();
      });
      // Keyboard: Enter / Space choose (options are focusable menuitemradio divs).
      opts[i].addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); }
      });
    }
    syncUi(readPref());
  }

  // First paint: apply before any stylesheet renders.
  apply(readPref(), false);

  // Follow the OS while the visitor is on 'system'.
  if (mq) {
    var onOs = function () { if (readPref() === 'system') apply('system', false); };
    if (mq.addEventListener) mq.addEventListener('change', onOs);
    else if (mq.addListener) mq.addListener(onOs);
  }

  // Another tab changed the choice → follow it.
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(readPref(), false); });

  window.STRIXTheme = { get: readPref, set: setPref, resolved: function () { return root.getAttribute('data-theme'); }, wire: wire };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
