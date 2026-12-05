/* ============================================================================
   STRIX site — shared layout chrome (single source): nav + footer + modals.
   Classic script. Injects markup into placeholders so every page shares one
   source for navigation, footer and the auth/board/admin modals.

   Each page provides:
     <body data-page="home|verification|pricing|...">
     <div id="site-nav"></div>      (top of body)
     <div id="site-footer"></div>   (after <main>)
     <div id="site-modals"></div>   (before scripts)

   MUST load AFTER i18n.js and BEFORE auth.js / board.js (those query the
   injected DOM at parse time). Injection here is synchronous.
   ============================================================================ */

/* ----------------------------------------------------------------------------
   window.escHtml — HTML escaping, single source for the whole site.

   Lives here because layout.js is the first script every page loads (see the
   include order in each *.html and in the generated /ko/ /ja/ /zh/ copies), so
   auth.js, board.js, billing.js, cmUpload.js and community.js can all rely on
   it without a new <script> tag — adding one would mean regenerating the 27
   translated pages.

   Why this exists at all: the admin member list rendered `name` and
   `affiliation` straight into a table. Any registered user can write their own
   `name` (`grant update (name, affiliation, phone) on profiles to authenticated`),
   so a payload there runs in the ADMIN's session the moment the list is opened —
   and the RLS policies treat that one account as full site authority.
   Single source: security_hardening_devplan.md §5 SEC-04a.

   All five characters matter. Escaping only `&<>` leaves attribute context
   open — `class="st-<value>"` is escaped out with a plain quote, which is
   exactly the second defect (SEC-04b). Do not "simplify" this list.

   Machine check: cd frontend && npm run check:site-html-escape
   -------------------------------------------------------------------------- */
(function () {
  'use strict';
  var MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  window.escHtml = function escHtml(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) { return MAP[c]; });
  };
})();

(function () {
  'use strict';

  var page = (document.body && document.body.dataset.page) || 'home';
  var isHome = page === 'home';

  /* Path back to the CURRENT LANGUAGE root, declared by the page itself
     (scripts/site/). './' at the site root and inside /ko/; '../' from a page one
     level deeper such as /verification/SB1.html. Prefixing every nav and footer
     link with it keeps navigation inside the language the reader is browsing:
     from /ko/product.html, './verification.html' resolves to /ko/verification.html.
     See site_seo_discoverability_devplan.md §3.3. */
  var NAV_BASE = document.documentElement.getAttribute('data-nav-base') || './';
  function nav(file) { return NAV_BASE + file; }

  /* Path back to the SITE ROOT (English root), declared by the page itself.
     './' at the site root; '../' inside /ko/, /ja/, /zh/, /tools/, /verification/.
     Used for English-only root pages (US code guides, free calculators) so links
     always resolve cleanly from translated directories and subdirectories. */
  var LANG_BASE = document.documentElement.getAttribute('data-lang-base') || './';
  function root(file) { return LANG_BASE + file; }

  // Anchor that lives on the home page: use in-page hash when already home,
  // otherwise jump to index.html#hash.
  function home(hash) { return isHome ? ('#' + hash) : (nav('index.html') + '#' + hash); }

  // STRIX wordmark: inline SVG. The X (diagonals + corner nodes) is the priority —
  // it matches the letter height (72 units). The frame square sits INSIDE the X (6~66).
  var LOGOMARK = '' +
    '<svg class="logo-svg" viewBox="0 0 332 96" fill="none" role="img" aria-label="STRIX">' +
      '<text x="0" y="84" textLength="238" lengthAdjust="spacingAndGlyphs" font-family="\'Arial Black\',\'Arial\',sans-serif" font-weight="900" font-size="100" letter-spacing="-1" fill="#ffffff">STRI</text>' +
      '<g transform="translate(252,12)">' +
        '<rect x="6" y="6" width="60" height="60" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="3"/>' +
        '<line x1="0" y1="0" x2="72" y2="72" stroke="#4ec9b0" stroke-width="13" stroke-linecap="round"/>' +
        '<line x1="72" y1="0" x2="0" y2="72" stroke="#3a9bdc" stroke-width="13" stroke-linecap="round"/>' +
        '<circle cx="0" cy="0" r="7" fill="#ffffff"/><circle cx="72" cy="0" r="7" fill="#ffffff"/>' +
        '<circle cx="0" cy="72" r="7" fill="#ffffff"/><circle cx="72" cy="72" r="7" fill="#ffffff"/>' +
      '</g>' +
    '</svg>';

  // Theme icons — static literals only (stroke = currentColor, so they follow the button colour).
  var ICON_SUN  = '<svg class="theme-ico ico-light" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  var ICON_MOON = '<svg class="theme-ico ico-dark" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>';
  var ICON_SYS  = '<svg class="theme-ico ico-system" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4"/></svg>';

  var NAV = '' +
    '<header class="nav" id="nav"><div class="container">' +
      '<a href="' + (isHome ? '#top' : nav('index.html')) + '" class="nav-logo">' + LOGOMARK +
        '<span class="logo-sub" data-i18n="nav.sub">Structural Technology</span></a>' +
      '<ul class="nav-links" id="navLinks">' +
        '<li><a href="' + nav('product.html') + '" data-nav="product" data-i18n="nav.product">Product</a></li>' +
        '<li><a href="' + nav('verification.html') + '" data-nav="verification" data-i18n="nav.verification">Verification</a></li>' +
        '<li><a href="' + escHtml(root('tools/index.html')) + '" data-nav="tools" data-i18n="nav.tools">Tools</a></li>' +
        '<li><a href="' + nav('ai.html') + '" data-nav="ai" data-i18n="nav.ai">AI</a></li>' +
        '<li><a href="' + nav('pricing.html') + '" data-nav="pricing" data-i18n="nav.pricing">Pricing</a></li>' +
        '<li><a href="' + nav('resources.html') + '" data-nav="resources" data-i18n="nav.resources">Resources</a></li>' +
        '<li><a href="' + nav('community.html') + '" data-nav="community" data-i18n="nav.community">Community</a></li>' +
        '<li><a href="' + nav('brand.html') + '" data-nav="brand" data-i18n="nav.brand">Brand</a></li>' +
        '<li><a href="' + home('download') + '" data-nav="download" data-i18n="nav.download">Download</a></li>' +
      '</ul>' +
      '<div class="nav-right">' +
        '<div class="nav-auth" id="navAuthOut">' +
          '<button class="btn-login"  onclick="openModal(\'login\')"  data-i18n="auth.login">Log in</button>' +
          '<button class="btn-signup" onclick="openModal(\'signup\')" data-i18n="auth.signup">Sign up</button>' +
        '</div>' +
        '<div class="user-menu" id="navAuthIn" style="display:none">' +
          '<button class="user-btn" id="userBtn">' +
            '<div class="user-avatar" id="userAvatar">?</div>' +
            '<span id="userDisplayName">-</span>' +
            '<span style="font-size:9px;margin-left:2px">▾</span>' +
          '</button>' +
          '<div class="user-dropdown" id="userDropdown">' +
            '<div class="udrop-info">' +
              '<div class="u-name"  id="dropName">-</div>' +
              '<div class="u-email" id="dropEmail">-</div>' +
              '<div class="u-exp"   id="dropExp">-</div>' +
            '</div>' +
            '<a class="udrop-item" href="' + nav('account.html') + '">👤 <span data-i18n="nav.account">Account</span></a>' +
            '<button class="udrop-item logout" onclick="handleLogout()">🚪 <span data-i18n="auth.logout">Log out</span></button>' +
          '</div>' +
        '</div>' +
        // Colour theme (wired by js/theme.js · site_theme_devplan.md). Static markup only.
        '<div class="theme-selector" id="themeSelector">' +
          '<button class="theme-btn" id="themeBtn" type="button" aria-haspopup="menu" aria-expanded="false" data-i18n-title="theme.label" title="Theme">' +
            ICON_SUN + ICON_MOON + ICON_SYS +   // CSS shows the one matching data-pref
            '<span class="theme-btn-label" data-i18n="theme.label">Theme</span><span class="arrow">▾</span>' +
          '</button>' +
          '<div class="theme-dropdown" id="themeDropdown" role="menu">' +
            '<div class="theme-option" role="menuitemradio" tabindex="0" data-theme-opt="light">' + ICON_SUN + '<span data-i18n="theme.light">Light</span></div>' +
            '<div class="theme-option" role="menuitemradio" tabindex="0" data-theme-opt="dark">' + ICON_MOON + '<span data-i18n="theme.dark">Dark</span></div>' +
            '<div class="theme-option" role="menuitemradio" tabindex="0" data-theme-opt="system">' + ICON_SYS + '<span data-i18n="theme.system">System</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="lang-selector" id="langSelector">' +
          '<button class="lang-btn" id="langBtn">' +
            '<span id="langFlag">🇺🇸</span><span id="langLabel">English</span><span class="arrow">▾</span>' +
          '</button>' +
          '<div class="lang-dropdown" id="langDropdown">' +
            '<div class="lang-option active" data-lang="en"><span class="flag">🇺🇸</span> English</div>' +
            '<div class="lang-option"        data-lang="ko"><span class="flag">🇰🇷</span> 한국어</div>' +
            '<div class="lang-option"        data-lang="ja"><span class="flag">🇯🇵</span> 日本語</div>' +
            '<div class="lang-option"        data-lang="zh"><span class="flag">🇨🇳</span> 中文 (简体)</div>' +
          '</div>' +
        '</div>' +
        '<button class="nav-toggle" id="navToggle" aria-label="Menu">☰</button>' +
      '</div>' +
    '</div></header>';

  var BIZ_SEP = '<span class="footer-biz-sep"> | </span>';

  var FOOTER = '' +
    '<footer class="footer"><div class="container">' +
      '<div class="footer-brand"><div class="nav-logo">' + LOGOMARK + '</div>' +
        // Business information. Values and the outstanding [placeholders] come from
        // pricing_payment_devplan.md §17.10 — do not fill a placeholder by guessing.
        '<div class="footer-biz">' +
          '<p><span data-i18n="foot.bizName">LPK SOFT Co., Ltd. (주식회사 엘피케이소프트)</span>' + BIZ_SEP +
            '<span data-i18n="foot.bizRepLabel">Representative</span> 김시범</p>' +
          '<p><span data-i18n="foot.bizRegLabel">Business Registration No.</span> 592-81-03752</p>' +
          '<p><span data-i18n="foot.bizMailOrderLabel">Mail-order Report No.</span> ' +
            '2026-서울송파-3076 ' +
            '(<span data-i18n="foot.mailOrderOffice">Songpa-gu Office, Seoul</span>)</p>' +
          '<p><span data-i18n="foot.bizAddrLabel">Address</span> 서울특별시 송파구 거마로 11, 창원빌딩 3층 370호 (거여동)</p>' +
          '<p><span data-i18n="foot.bizPhoneLabel">Phone</span> ' +
            '<a href="tel:+827052755735">070-5275-5735</a>' + BIZ_SEP +
            '<span data-i18n="foot.bizEmailLabel">Email</span> ' +
            '<a href="mailto:support@lpksoft.com">support@lpksoft.com</a></p>' +
          '<p><span data-i18n="foot.bizHostLabel">Hosting</span> ' +
            '<span data-i18n="foot.bizHost">GitHub, Inc. (GitHub Pages)</span>' + BIZ_SEP +
            '<a href="https://www.ftc.go.kr/bizCommPop.do?wrkr_no=5928103752" target="_blank" rel="noopener" data-i18n="foot.bizCheck">Business info</a></p>' +
        '</div>' +
      '</div>' +
      '<div class="footer-col"><h4 data-i18n="foot.product">Product</h4>' +
        '<a href="' + nav('product.html') + '" data-i18n="nav.product">Product</a>' +
        '<a href="' + nav('verification.html') + '" data-i18n="nav.verification">Verification</a>' +
        '<a href="' + nav('ai.html') + '" data-i18n="nav.ai">AI</a>' +
        '<a href="' + nav('pricing.html') + '" data-i18n="nav.pricing">Pricing</a>' +
        '<a href="' + escHtml(root('aci-318.html')) + '">ACI 318-19</a>' +
        '<a href="' + escHtml(root('asce-7.html')) + '">ASCE 7-22</a>' +
        '<a href="' + escHtml(root('aisc-360.html')) + '">AISC 360-22</a>' +
      '</div>' +
      '<div class="footer-col"><h4 data-i18n="foot.resources">Resources</h4>' +
        '<a href="' + nav('resources.html') + '" data-i18n="nav.resources">Resources</a>' +
        '<a href="' + escHtml(root('tools/index.html')) + '">Free Calculators</a>' +
        '<a href="' + nav('community.html') + '" data-i18n="nav.community">Community</a>' +
        '<a href="' + home('download') + '" data-i18n="nav.download">Download</a>' +
      '</div>' +
      '<div class="footer-col"><h4 data-i18n="foot.company">Company</h4>' +
        '<a href="' + nav('community.html#b/qna') + '" data-i18n="foot.contact">Contact</a>' +
        '<a href="' + nav('terms.html') + '" data-i18n="foot.terms">Terms of Service</a>' +
        '<a href="' + nav('privacy.html') + '" class="footer-strong" data-i18n="foot.privacy">Privacy Policy</a>' +
        '<a href="' + nav('refund.html') + '" data-i18n="foot.refund">Refund Policy</a>' +
      '</div>' +
    '</div>' +
    '<div class="container footer-bottom">' +
      '<span data-i18n="foot.copyright">© 2026 LPK SOFT Co., Ltd. All rights reserved.</span>' +
      '<span class="mono" style="color:var(--text-mute)">Built with React · Electron</span>' +
    '</div></footer>';

  var MODALS = '' +
    // login
    '<div class="modal-overlay" id="loginModal"><div class="auth-modal">' +
      '<button class="auth-close" onclick="closeModal(\'loginModal\')">×</button>' +
      '<div class="auth-modal-title" data-i18n="auth.login_title">Log In</div>' +
      '<div class="auth-modal-sub" data-i18n="auth.login_sub">Welcome back to STRIX</div>' +
      '<div class="auth-msg error" id="loginError"></div>' +
      '<form id="loginForm" onsubmit="handleLogin(event)">' +
        '<div class="auth-field"><label data-i18n="auth.email">Email</label>' +
          '<input id="li_email" type="email" autocomplete="email" required data-i18n-ph="auth.email_ph"></div>' +
        '<div class="auth-field"><label data-i18n="auth.password">Password</label>' +
          '<input id="li_password" type="password" autocomplete="current-password" required data-i18n-ph="auth.password_ph"></div>' +
        '<div class="auth-forgot"><a onclick="switchModal(\'login\',\'forgot\')" data-i18n="auth.forgot_link">Forgot your password?</a></div>' +
        '<button class="auth-submit" id="loginBtn" type="submit" data-i18n="auth.login_btn">Log In</button>' +
      '</form>' +
      '<div class="auth-switch"><span data-i18n="auth.no_account">Don\'t have an account?</span> ' +
        '<a onclick="switchModal(\'login\',\'signup\')" data-i18n="auth.signup_link">Sign up</a></div>' +
    '</div></div>' +
    // forgot password — request a reset link (password_reset_devplan.md)
    '<div class="modal-overlay" id="forgotModal"><div class="auth-modal">' +
      '<button class="auth-close" onclick="closeModal(\'forgotModal\')">×</button>' +
      '<div class="auth-modal-title" data-i18n="auth.forgot_title">Reset Password</div>' +
      '<div class="auth-modal-sub" data-i18n="auth.forgot_sub">Enter your account email and we will send you a link to set a new password.</div>' +
      '<div class="auth-msg error" id="forgotError"></div>' +
      '<div class="auth-msg success" id="forgotSuccess"></div>' +
      '<form id="forgotForm" onsubmit="handleForgot(event)">' +
        '<div class="auth-field"><label data-i18n="auth.email">Email</label>' +
          '<input id="fp_email" type="email" autocomplete="email" required data-i18n-ph="auth.email_ph"></div>' +
        '<button class="auth-submit" id="forgotBtn" type="submit" data-i18n="auth.forgot_btn">Send Reset Link</button>' +
      '</form>' +
      '<div class="auth-switch"><a onclick="switchModal(\'forgot\',\'login\')" data-i18n="auth.back_to_login">Back to log in</a></div>' +
    '</div></div>' +
    // set new password — opened by the PASSWORD_RECOVERY event after the mail link
    '<div class="modal-overlay" id="recoveryModal"><div class="auth-modal">' +
      '<button class="auth-close" onclick="closeModal(\'recoveryModal\')">×</button>' +
      '<div class="auth-modal-title" data-i18n="auth.recovery_title">Set New Password</div>' +
      '<div class="auth-modal-sub" data-i18n="auth.recovery_sub">Enter a new password for your account.</div>' +
      '<div class="auth-msg error" id="recoveryError"></div>' +
      '<div class="auth-msg success" id="recoverySuccess"></div>' +
      '<form id="recoveryForm" onsubmit="handleRecovery(event)">' +
        '<div class="auth-field"><label data-i18n="auth.new_password">New Password</label>' +
          '<input id="rc_password" type="password" autocomplete="new-password" required data-i18n-ph="auth.password_ph"></div>' +
        '<div class="auth-field"><label data-i18n="auth.pw_confirm">Confirm Password</label>' +
          '<input id="rc_pw_confirm" type="password" autocomplete="new-password" required data-i18n-ph="auth.pw_confirm_ph"></div>' +
        '<button class="auth-submit" id="recoveryBtn" type="submit" data-i18n="auth.recovery_btn">Change Password</button>' +
      '</form>' +
    '</div></div>' +
    // signup
    '<div class="modal-overlay" id="signupModal"><div class="auth-modal">' +
      '<button class="auth-close" onclick="closeModal(\'signupModal\')">×</button>' +
      '<div class="auth-modal-title" data-i18n="auth.signup_title">Create Account</div>' +
      '<div class="auth-modal-sub" data-i18n="auth.signup_sub">Beta — 30 days free</div>' +
      '<div class="auth-msg error" id="signupError"></div>' +
      '<div class="auth-msg success" id="signupSuccess"></div>' +
      '<form id="signupForm" onsubmit="handleSignup(event)">' +
        '<div class="auth-row">' +
          '<div class="auth-field"><label data-i18n="auth.name">Name</label>' +
            '<input id="su_name" type="text" required data-i18n-ph="auth.name_ph"></div>' +
          '<div class="auth-field"><label data-i18n="auth.affiliation">Affiliation</label>' +
            '<input id="su_affiliation" type="text" required data-i18n-ph="auth.affiliation_ph"></div>' +
        '</div>' +
        '<div class="auth-field"><label data-i18n="auth.email">Email</label>' +
          '<input id="su_email" type="email" autocomplete="email" required data-i18n-ph="auth.email_ph"></div>' +
        '<div class="auth-field"><label data-i18n="auth.phone">Phone Number</label>' +
          '<input id="su_phone" type="tel" required data-i18n-ph="auth.phone_ph"></div>' +
        '<div class="auth-row">' +
          '<div class="auth-field"><label data-i18n="auth.password">Password</label>' +
            '<input id="su_password" type="password" autocomplete="new-password" required data-i18n-ph="auth.password_ph"></div>' +
          '<div class="auth-field"><label data-i18n="auth.pw_confirm">Confirm Password</label>' +
            '<input id="su_pw_confirm" type="password" autocomplete="new-password" required data-i18n-ph="auth.pw_confirm_ph"></div>' +
        '</div>' +
        '<button class="auth-submit" id="signupBtn" type="submit" data-i18n="auth.signup_btn">Create Account</button>' +
      '</form>' +
      '<div class="auth-switch"><span data-i18n="auth.has_account">Already have an account?</span> ' +
        '<a onclick="switchModal(\'signup\',\'login\')" data-i18n="auth.login_link">Log in</a></div>' +
    '</div></div>' +
    // admin badge
    '<div id="adminBadge"><span class="admin-tag">🛠 Admin Mode</span>' +
      '<button class="admin-members-btn" onclick="openMembersModal()">👥 Members</button></div>' +
    // members
    // members dashboard — 내용은 js/admin-members.js 가 그린다(운영자가 열 때만 불러온다)
    '<div id="membersModal"></div>' +
    // quick buttons
    '<div id="quickBtns">' +
      '<button onclick="location.href=\'' + nav('community.html') + '\'" title="Community" style="font-size:18px">💡</button>' +
      '<button onclick="window.scrollTo({top:0,behavior:\'smooth\'})" title="Top">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg></button>' +
      '<button onclick="window.scrollTo({top:document.body.scrollHeight,behavior:\'smooth\'})" title="Bottom">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></button>' +
    '</div>' +
    // feature board
    '<div id="boardModal"><div class="board-box">' +
      '<div class="board-head"><h3>💡 <span data-i18n="board.title">Feature Requests</span></h3>' +
        '<button class="board-close" onclick="closeBoard()">×</button></div>' +
      '<div id="boardList" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
        '<div class="board-toolbar"><div class="board-chips" id="boardChips">' +
          '<button class="board-chip active" data-cat="all">All</button>' +
          '<button class="board-chip" data-cat="analysis">Analysis</button>' +
          '<button class="board-chip" data-cat="design">Design</button>' +
          '<button class="board-chip" data-cat="ui">UI</button>' +
          '<button class="board-chip" data-cat="bug">Bug</button>' +
          '<button class="board-chip" data-cat="etc">Etc</button>' +
        '</div><div class="board-sort">' +
          '<select id="boardSort" class="board-chip" style="cursor:pointer">' +
            '<option value="top">▲ Top voted</option><option value="recent">🕒 Recent</option></select>' +
          '<button class="board-newbtn" onclick="boardShowNew()" data-i18n="board.new">+ New Request</button>' +
        '</div></div>' +
        '<div class="board-body" id="boardBody"><div class="board-empty">Loading…</div></div>' +
      '</div>' +
      '<div id="boardDetail" class="board-body" style="display:none"></div>' +
      '<div id="boardNew" class="board-body" style="display:none"></div>' +
    '</div></div>';

  function inject(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }
  inject('site-nav', NAV);
  inject('site-footer', FOOTER);
  inject('site-modals', MODALS);

  // Colour theme switcher. js/theme.js normally ran already in <head> (generated
  // SEO:ANALYTICS block); if a page missed that tag, load it here as a fallback so
  // the page still follows the visitor's choice (one late repaint, not a dead button).
  if (window.STRIXTheme) {
    window.STRIXTheme.wire();
  } else {
    var ts = document.createElement('script');
    ts.src = root('js/theme.js');
    document.head.appendChild(ts);
  }

  // Install-warning help — one component, mounted under every download button
  // (<div data-install-help></div>). dl.warn.review is the "signing under review"
  // sentence on its own key: delete that key's use here once the code-signing
  // certificate is applied.
  var INSTALL_HELP =
    '<details class="install-help">' +
      '<summary data-i18n="dl.warn.title">Seeing a warning when you install?</summary>' +
      '<div class="install-help-body">' +
        '<p><span data-i18n="dl.warn.review">The company code-signing certificate for the STRIX installer is currently under review by Microsoft.</span> ' +
          '<span data-i18n="dl.warn.smartscreen">Until then, Windows may show a "Windows protected your PC" window.</span></p>' +
        '<ol>' +
          '<li data-i18n="dl.warn.step1">In that window, click "More info".</li>' +
          '<li data-i18n="dl.warn.step2">On the screen that shows the publisher, click "Run anyway".</li>' +
        '</ol>' +
        '<p data-i18n="dl.warn.av">If your antivirus software blocks the installation or an analysis, add the STRIX installation folder as an exception. Download the installer only from lpksoft.com.</p>' +
      '</div>' +
    '</details>';
  Array.prototype.forEach.call(document.querySelectorAll('[data-install-help]'), function (el) {
    el.innerHTML = INSTALL_HELP;
  });

  // Active nav link for the current page
  var active = document.querySelector('.nav-links a[data-nav="' + page + '"]');
  if (active) active.classList.add('active');
})();
