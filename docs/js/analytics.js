/* ============================================================================
   STRIX site — analytics, UTM attribution & conversion tracking.
   Classic script (loaded with defer from <head>).

   To activate tracking, fill in GA4_MEASUREMENT_ID (e.g. 'G-XXXXXXXXXX') and,
   optionally, Google Ads conversion IDs below. When GA4_MEASUREMENT_ID and
   ADS_CONVERSION_ID are both empty, no external script is loaded (safe no-op).
   ============================================================================ */
(function () {
  'use strict';

  var CONFIG = {
    GA4_MEASUREMENT_ID: 'G-NTN66YSDLK',
    ADS_CONVERSION_ID:  '',
    ADS_DOWNLOAD_LABEL: '',
    ADS_SIGNUP_LABEL:   ''
  };

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var UTM_STORAGE_KEY = 'strix_utm_v1';

  /* ── UTM capture & sessionStorage persistence ── */
  function readStoredUtm() {
    try {
      var raw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function captureUtm() {
    var stored = readStoredUtm();
    var search = window.location && window.location.search;
    if (!search || typeof window.URLSearchParams !== 'function') return stored;

    try {
      var params = new window.URLSearchParams(search);
      var updated = false;
      for (var i = 0; i < UTM_KEYS.length; i++) {
        var key = UTM_KEYS[i];
        var val = params.get(key);
        if (val) {
          stored[key] = val;
          updated = true;
        }
      }
      if (updated) {
        window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(stored));
      }
    } catch (e) {
      // sessionStorage may be unavailable in restricted browsing modes
    }
    return stored;
  }

  var activeUtm = captureUtm();

  /* ── Dynamic gtag loader (no-op when IDs are empty) ── */
  var hasGa4 = Boolean(CONFIG.GA4_MEASUREMENT_ID);
  var hasAds = Boolean(CONFIG.ADS_CONVERSION_ID);
  var trackingEnabled = hasGa4 || hasAds;

  if (trackingEnabled) {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function () { window.dataLayer.push(arguments); };
    }
    window.gtag('js', new Date());
    if (hasGa4) {
      window.gtag('config', CONFIG.GA4_MEASUREMENT_ID, { anonymize_ip: true });
    }
    if (hasAds) {
      window.gtag('config', CONFIG.ADS_CONVERSION_ID);
    }

    var loaderId = CONFIG.GA4_MEASUREMENT_ID || CONFIG.ADS_CONVERSION_ID;
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(loaderId);
    (document.head || document.documentElement).appendChild(script);
  }

  /* ── Event dispatch helper ── */
  function pageContext() {
    var root = document.documentElement;
    var ctx = {
      page_lang: (root && (root.getAttribute('data-static-lang') || root.lang)) || 'en',
      page_path: (root && root.getAttribute('data-page-path')) || (window.location && window.location.pathname) || ''
    };
    for (var i = 0; i < UTM_KEYS.length; i++) {
      var k = UTM_KEYS[i];
      if (activeUtm[k]) ctx[k] = activeUtm[k];
    }
    return ctx;
  }

  function trackEvent(eventName, params) {
    if (!trackingEnabled || typeof window.gtag !== 'function') return;
    var payload = pageContext();
    if (params && typeof params === 'object') {
      for (var k in params) {
        if (Object.prototype.hasOwnProperty.call(params, k) && params[k] !== undefined && params[k] !== '') {
          payload[k] = params[k];
        }
      }
    }
    window.gtag('event', eventName, payload);
  }

  function trackAdsConversion(label) {
    if (!hasAds || !label || typeof window.gtag !== 'function') return;
    window.gtag('event', 'conversion', {
      send_to: CONFIG.ADS_CONVERSION_ID + '/' + label
    });
  }

  /* ── Delegated click tracking for conversion actions ── */
  function cleanText(el) {
    var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return text.length > 80 ? text.slice(0, 80) : text;
  }

  function hrefOf(el) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    return el.getAttribute('href') || '';
  }

  function isPdfHref(href) {
    if (!href) return false;
    var clean = href.split('#')[0].split('?')[0];
    return /\.pdf$/i.test(clean);
  }

  document.addEventListener('click', function (e) {
    var node = e.target && e.target.closest
      ? e.target.closest('[data-track], a[href], button, [data-pdf]')
      : null;
    if (!node) return;

    var trackAttr = (node.getAttribute('data-track') || '').trim().toLowerCase();
    var href = hrefOf(node);
    var pdfAttr = node.getAttribute('data-pdf') || '';
    var id = node.id || '';

    var baseParams = {
      link_url: href || pdfAttr || '',
      link_text: cleanText(node),
      track_id: trackAttr || ''
    };

    // 1. Download click
    if (
      trackAttr === 'download' ||
      id === 'dlWin' ||
      /(\.exe($|[?#])|DCR-Setup)/i.test(href)
    ) {
      trackEvent('download_click', baseParams);
      trackAdsConversion(CONFIG.ADS_DOWNLOAD_LABEL);
      return;
    }

    // 2. Signup / account click
    if (
      trackAttr === 'signup' ||
      /(^|\/)account\.html($|[?#])/i.test(href) ||
      (node.classList && node.classList.contains('btn-signup'))
    ) {
      trackEvent('signup_click', baseParams);
      trackAdsConversion(CONFIG.ADS_SIGNUP_LABEL);
      return;
    }

    // 3. Sample PDF / verification report PDF open
    if (
      trackAttr === 'sample-pdf' ||
      isPdfHref(href) ||
      Boolean(pdfAttr)
    ) {
      trackEvent('sample_pdf_open', baseParams);
      return;
    }

    // 4. General CTA click
    if (trackAttr) {
      trackEvent('cta_click', baseParams);
    }
  }, true);

  window.STRIX_ANALYTICS = {
    config: CONFIG,
    track: trackEvent,
    getUtm: function () { return readStoredUtm(); }
  };
})();
