/**
 * Live IPO - Mobile Dark Fintech UI, Bottom Navigation, Watchlist & Capacitor Bridge
 * Runs only on user-facing pages (never on admin.html / login.html).
 */
(function () {
    'use strict';

    const APP_PREVIEW_VER = '2026.12.31.1';
    const WATCHLIST_KEY = 'live_ipo_watchlist_v1';
    const INDICES_CACHE_KEY = 'live_ipo_indices_cache_v1';
    const MASTER_CACHE_KEY = 'live_ipo_master_cloud_data';
    const TAB_ORDER = ['live', 'upcoming', 'allotment', 'listing', 'closed'];
    const TAB_LABELS = {
        live: 'Live',
        upcoming: 'Upcoming',
        allotment: 'Allotment',
        listing: 'Listing Today',
        closed: 'Closed'
    };
    const SORT_MODES = ['latest', 'sub', 'profit'];
    const SORT_LABELS = {
        latest: '⇅ Latest First',
        sub: '⇅ Most Subscribed',
        profit: '⇅ Highest Profit'
    };

    const state = {
        activeTab: 'live',
        showMainboard: true,
        showSme: true,
        search: '',
        sortIdx: 0,
        masterMap: null,
        parsedCacheMapRef: null,
        parsedCacheDayKey: '',
        parsedList: [],
        lastSlideDir: 0,
        suppressNextCardClick: false,
        indicesLoaded: false,
        nifty: null,
        sensex: null,
        liveQuoteCache: {},
        liveQueue: [],
        liveQueuedIds: new Set(),
        liveInFlight: 0,
        liveObserver: null,
        liveRenderGen: 0
    };

    function isUserPortalPage() {
        return Boolean(document.querySelector('aside.sidebar') && document.querySelector('main.main-content'));
    }

    function getCurrentFileName() {
        const clean = (window.location.pathname || '').split('/').pop() || 'index.html';
        return clean.includes('.') ? clean : 'index.html';
    }

    function isHomeIndexPage() {
        const fn = getCurrentFileName().toLowerCase();
        return fn === 'index.html' || fn === '';
    }

    function buildPageHref(href) {
        try {
            const params = new URLSearchParams(window.location.search);
            let out = href;
            if (params.get('app') === '1' && !out.startsWith('http')) {
                if (!out.includes('app=1')) {
                    out += (out.includes('?') ? '&' : '?') + 'app=1';
                }
                const isNative = Boolean(window.__LIVEIPO_APP_MODE__ || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()));
                if (!isNative && !out.includes('_pv=')) {
                    out += `&_pv=${APP_PREVIEW_VER}`;
                }
            }
            return out;
        } catch (_) {}
        return href;
    }

    function showMobileToast(msg) {
        let el = document.getElementById('liveIpoMobileToast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'liveIpoMobileToast';
            el.className = 'mobile-toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(el._timer);
        el._timer = setTimeout(() => el.classList.remove('show'), 2200);
    }
    window.showLiveIpoMobileToast = showMobileToast;

    function getWatchlistIds() {
        try {
            const arr = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]');
            return Array.isArray(arr) ? arr.map(String) : [];
        } catch (_) {
            return [];
        }
    }

    function saveWatchlistIds(arr) {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify([...new Set(arr)]));
        syncWatchlistFabCount();
    }

    function toggleWatchlistIpo(ipoId, evt) {
        if (evt) { evt.preventDefault(); evt.stopPropagation(); }
        const id = String(ipoId || '').trim();
        if (!id) return;
        const list = getWatchlistIds();
        const exists = list.includes(id);
        const next = exists ? list.filter(x => x !== id) : [id, ...list];
        saveWatchlistIds(next);
        showMobileToast(exists ? 'Removed from Watchlist' : 'Saved to Watchlist');
        if (state.masterMap) renderMobileHomeFeed(state.masterMap);
    }

    function syncWatchlistFabCount() {
        const badge = document.getElementById('mFabWatchlistCount');
        if (!badge) return;
        const count = getWatchlistIds().length;
        badge.textContent = String(count);
        badge.style.display = count > 0 ? 'flex' : 'none';
    }

    function getResponsiveState() {
        const hasAppParam = new URLSearchParams(window.location.search).get('app') === '1';
        const isNative = Boolean(window.__LIVEIPO_APP_MODE__ || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()));
        return window.innerWidth <= 900 || hasAppParam || isNative;
    }

    function applyThemeAndMobileClasses() {
        if (!isUserPortalPage()) return;
        const isMobileUi = getResponsiveState();
        document.body.classList.toggle('is-mobile-ui', isMobileUi);
        if (isHomeIndexPage()) {
            document.body.classList.add('home-index-page');
        }

        const savedTheme = localStorage.getItem('live_ipo_theme_v1');
        const useDark = savedTheme ? (savedTheme === 'dark') : isMobileUi;
        document.body.classList.toggle('theme-dark', useDark);
        syncThemeToggleIcon(useDark);
        syncCapacitorStatusBar(useDark);
    }

    window.toggleLiveIpoTheme = function () {
        const nextDark = !document.body.classList.contains('theme-dark');
        localStorage.setItem('live_ipo_theme_v1', nextDark ? 'dark' : 'light');
        document.body.classList.toggle('theme-dark', nextDark);
        syncThemeToggleIcon(nextDark);
        syncCapacitorStatusBar(nextDark);
        window.dispatchEvent(new CustomEvent('live_ipo_theme_changed', { detail: { dark: nextDark } }));
    };

    function syncThemeToggleIcon(isDark) {
        const btn = document.getElementById('mThemeToggleBtn');
        if (btn) btn.textContent = isDark ? '☀️' : '🌙';
    }

    function syncCapacitorStatusBar(isDark) {
        try {
            const StatusBar = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
            if (!StatusBar) return;
            StatusBar.setBackgroundColor({ color: isDark ? '#131521' : '#ffffff' }).catch(() => {});
            StatusBar.setStyle({ style: isDark ? 'DARK' : 'LIGHT' }).catch(() => {});
        } catch (_) {}
    }

    let lastHandledAuthJwt = '';

    function handleAppDeepLinkUrl(rawUrl) {
        try {
            const urlStr = String(rawUrl || '').trim();
            if (!urlStr) return;
            const lower = urlStr.toLowerCase();
            if (!lower.includes('liveipo://auth') && !lower.includes('in.liveipo.app://auth') && !lower.startsWith('intent://auth')) return;

            const queryPart = urlStr.split('#')[0].split('?')[1] || '';
            const hashPart = urlStr.split('#')[1] || '';
            const qParams = new URLSearchParams(queryPart);
            const hParams = new URLSearchParams(hashPart);
            const jwt = qParams.get('jwt') || qParams.get('credential') || hParams.get('jwt') || hParams.get('credential') || '';
            if (!jwt || jwt === lastHandledAuthJwt) return;
            lastHandledAuthJwt = jwt;

            const completeSignIn = () => {
                if (typeof window.handleGoogleSignIn === 'function') {
                    window.handleGoogleSignIn({ credential: jwt });
                    if (typeof window.closeAuthModal === 'function') window.closeAuthModal();
                    showMobileToast('✓ Signed in with Google!');
                    try {
                        const Plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
                        if (Plugins.Browser && typeof Plugins.Browser.close === 'function') {
                            Plugins.Browser.close().catch(() => {});
                        }
                    } catch (_) {}
                    return true;
                }
                return false;
            };

            if (!completeSignIn()) {
                let tries = 0;
                const iv = setInterval(() => {
                    tries++;
                    if (completeSignIn() || tries > 25) clearInterval(iv);
                }, 150);
            }
        } catch (_) {}
    }
    window.LiveIpoHandleDeepLink = handleAppDeepLinkUrl;

    function initCapacitorNativeHooks() {
        try {
            const Plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
            if (Plugins.SplashScreen && typeof Plugins.SplashScreen.hide === 'function') {
                Plugins.SplashScreen.hide().catch(() => {});
            }
            if (Plugins.App) {
                if (typeof Plugins.App.addListener === 'function') {
                    Plugins.App.addListener('appUrlOpen', (event) => {
                        if (event && event.url) handleAppDeepLinkUrl(event.url);
                    });
                    Plugins.App.addListener('backButton', ({ canGoBack }) => {
                        if (closeAnyOverlay()) return;
                        if (!isHomeIndexPage() && canGoBack) {
                            window.history.back();
                            return;
                        }
                        if (!isHomeIndexPage()) {
                            window.location.href = buildPageHref('index.html');
                            return;
                        }
                        Plugins.App.exitApp();
                    });
                }
                if (typeof Plugins.App.getLaunchUrl === 'function') {
                    Plugins.App.getLaunchUrl().then((launch) => {
                        if (launch && launch.url) handleAppDeepLinkUrl(launch.url);
                    }).catch(() => {});
                }
            }
        } catch (_) {}
    }

    function closeAnyOverlay() {
        const drawer = document.getElementById('liveIpoMobileDrawer');
        const sheet = document.getElementById('liveIpoMarketSheet');
        const wSheet = document.getElementById('liveIpoWatchlistSheet');
        const authModal = document.getElementById('liveIpoAuthModal');
        if (drawer && drawer.classList.contains('open')) {
            toggleMobileDrawer(false);
            return true;
        }
        if (sheet && sheet.classList.contains('open')) {
            toggleMarketSheet(false);
            return true;
        }
        if (wSheet && wSheet.classList.contains('open')) {
            toggleWatchlistSheet(false);
            return true;
        }
        if (authModal && authModal.classList.contains('open') && typeof window.closeAuthModal === 'function') {
            window.closeAuthModal();
            return true;
        }
        return false;
    }

    function toggleMobileDrawer(forceOpen) {
        const drawer = document.getElementById('liveIpoMobileDrawer');
        const backdrop = document.getElementById('liveIpoDrawerBackdrop');
        if (!drawer || !backdrop) return;
        const next = typeof forceOpen === 'boolean' ? forceOpen : !drawer.classList.contains('open');
        drawer.classList.toggle('open', next);
        backdrop.classList.toggle('open', next);
        if (next) {
            toggleMarketSheet(false);
            toggleWatchlistSheet(false);
        }
    }

    function toggleMarketSheet(forceOpen) {
        const sheet = document.getElementById('liveIpoMarketSheet');
        const backdrop = document.getElementById('liveIpoSheetBackdrop');
        if (!sheet || !backdrop) return;
        const next = typeof forceOpen === 'boolean' ? forceOpen : !sheet.classList.contains('open');
        sheet.classList.toggle('open', next);
        backdrop.classList.toggle('open', next);
        if (next) {
            toggleMobileDrawer(false);
            toggleWatchlistSheet(false);
        }
    }

    function renderWatchlistSheetContent() {
        const body = document.getElementById('mWatchlistSheetBody');
        if (!body) return;
        const ids = getWatchlistIds();
        if (ids.length === 0) {
            body.innerHTML = `<div style="text-align:center;padding:24px 12px;color:#94a3b8;font-size:12.5px;">🔖 No bookmarked IPOs yet.<br/>Tap the bookmark icon on any IPO card to save it here.</div>`;
            return;
        }
        const master = state.masterMap || window.__LIVEIPO_MASTER_IPOS__ || {};
        body.innerHTML = ids.map(id => {
            const ipo = master[id];
            const title = ipo ? String(ipo.name || id).replace(/\s+Details$/i, '').trim() : id;
            const dates = ipo ? formatShortRange(ipo.openDate, ipo.closeDate) : 'Saved IPO';
            const href = buildPageHref(`ipo-detail.html?id=${encodeURIComponent(id)}`);
            return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(148,163,184,0.1);border:1px solid rgba(148,163,184,0.18);">
                    <a href="${href}" style="min-width:0;flex:1;text-decoration:none;color:inherit;">
                        <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeMobileHtml(title)}</div>
                        <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${escapeMobileHtml(dates)}</div>
                    </a>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                        <a href="${href}" class="m-btn-view" style="text-decoration:none;">View</a>
                        <button type="button" onclick="window.LiveIpoToggleWatchlist('${escapeMobileHtml(id)}', event); window.LiveIpoRenderWatchlistSheet && window.LiveIpoRenderWatchlistSheet();" style="background:rgba(239,68,68,0.14);color:#ef4444;border:none;border-radius:8px;padding:6px 9px;font-size:11.5px;font-weight:700;cursor:pointer;">✕</button>
                    </div>
                </div>
            `;
        }).join('');
    }
    window.LiveIpoRenderWatchlistSheet = renderWatchlistSheetContent;

    function toggleWatchlistSheet(forceOpen) {
        const sheet = document.getElementById('liveIpoWatchlistSheet');
        const backdrop = document.getElementById('liveIpoWatchlistBackdrop');
        if (!sheet || !backdrop) return;
        const next = typeof forceOpen === 'boolean' ? forceOpen : !sheet.classList.contains('open');
        if (next) renderWatchlistSheetContent();
        sheet.classList.toggle('open', next);
        backdrop.classList.toggle('open', next);
        if (next) {
            toggleMobileDrawer(false);
            toggleMarketSheet(false);
        }
    }

    function injectMobileShellDom() {
        const main = document.querySelector('main.main-content');
        if (!main || document.getElementById('liveIpoMobileAppBar')) return;

        const fn = getCurrentFileName().toLowerCase();
        const isDark = document.body.classList.contains('theme-dark');

        // 1. Mobile Top App Bar
        const appBar = document.createElement('header');
        appBar.id = 'liveIpoMobileAppBar';
        appBar.className = 'mobile-app-bar';
        appBar.innerHTML = `
            <a href="${buildPageHref('index.html')}" class="m-brand-left">
                <img src="liveipo-logo.jpg" alt="Live IPO" class="m-brand-logo" />
                <div class="m-brand-meta">
                    <span class="m-brand-title">Live IPO</span>
                    <span class="m-brand-sync"><span class="m-pulse-dot"></span> Portal Synced</span>
                </div>
            </a>
            <div class="m-bar-actions">
                <button type="button" class="m-icon-btn" id="mSearchFocusBtn" title="Search IPO">🔍</button>
                <a href="${buildPageHref('ipo-calendar.html')}" class="m-icon-btn" title="IPO Calendar">📅</a>
                <button type="button" class="m-icon-btn" id="mThemeToggleBtn" title="Toggle Dark/Light Theme">${isDark ? '☀️' : '🌙'}</button>
                <button type="button" class="m-icon-btn" id="mDrawerOpenBtn" title="Menu">☰</button>
            </div>
        `;
        main.insertBefore(appBar, main.firstChild);

        // 2. Slide-over Navigation Drawer mirroring Sidebar items
        const drawerBackdrop = document.createElement('div');
        drawerBackdrop.id = 'liveIpoDrawerBackdrop';
        drawerBackdrop.className = 'mobile-drawer-backdrop';
        const drawer = document.createElement('aside');
        drawer.id = 'liveIpoMobileDrawer';
        drawer.className = 'mobile-drawer';

        const sidebarMenu = document.querySelector('aside.sidebar .sidebar-menu');
        const menuHtml = sidebarMenu ? sidebarMenu.outerHTML : '';
        drawer.innerHTML = `
            <div class="mobile-drawer-head">
                <div style="display:flex;align-items:center;gap:9px;">
                    <img src="liveipo-logo.jpg" alt="Live IPO" style="height:26px;border-radius:6px;background:#146b3a;">
                    <span style="font-weight:800;font-size:15px;color:#fff;">Live IPO Menu</span>
                </div>
                <button type="button" id="mDrawerCloseBtn" style="background:rgba(255,255,255,0.12);border:none;color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-weight:700;">✕</button>
            </div>
            <div id="mDrawerUserCard" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:10px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;"></div>
            ${menuHtml}
        `;
        document.body.appendChild(drawerBackdrop);
        document.body.appendChild(drawer);

        drawer.querySelectorAll('a[href]').forEach(a => {
            const href = a.getAttribute('href');
            if (href && !href.startsWith('http') && !href.startsWith('#')) {
                a.setAttribute('href', buildPageHref(href));
            }
        });

        // 3. Market Quick Action Bottom Sheet
        const sheetBackdrop = document.createElement('div');
        sheetBackdrop.id = 'liveIpoSheetBackdrop';
        sheetBackdrop.className = 'mobile-sheet-backdrop';
        const sheet = document.createElement('div');
        sheet.id = 'liveIpoMarketSheet';
        sheet.className = 'mobile-market-sheet';
        sheet.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:15px;">📈 Live Stock Market Data</strong>
                <button type="button" id="mSheetCloseBtn" style="background:rgba(148,163,184,0.2);border:none;color:inherit;width:28px;height:28px;border-radius:8px;cursor:pointer;font-weight:700;">✕</button>
            </div>
            <div class="m-sheet-grid">
                <a class="m-sheet-tile" href="${buildPageHref('indices.html')}">📈 Live Indices</a>
                <a class="m-sheet-tile" href="${buildPageHref('indices-history.html')}">📅 Indices History</a>
                <a class="m-sheet-tile" href="${buildPageHref('index-stocks.html')}">🏢 Index Stocks</a>
                <a class="m-sheet-tile" href="${buildPageHref('stock-detail.html')}">📊 Stock Analysis</a>
                <a class="m-sheet-tile" href="${buildPageHref('fii-dii-activity.html')}" style="grid-column:span 2;">💰 FII / DII Cash &amp; F&amp;O Activity</a>
            </div>
        `;
        document.body.appendChild(sheetBackdrop);
        document.body.appendChild(sheet);

        // 3b. Watchlist Saved Bottom Sheet
        const wBackdrop = document.createElement('div');
        wBackdrop.id = 'liveIpoWatchlistBackdrop';
        wBackdrop.className = 'mobile-sheet-backdrop';
        const wSheet = document.createElement('div');
        wSheet.id = 'liveIpoWatchlistSheet';
        wSheet.className = 'mobile-market-sheet';
        wSheet.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong style="font-size:15px;">🔖 Saved IPO Watchlist</strong>
                <button type="button" id="mWatchlistSheetCloseBtn" style="background:rgba(148,163,184,0.2);border:none;color:inherit;width:28px;height:28px;border-radius:8px;cursor:pointer;font-weight:700;">✕</button>
            </div>
            <div id="mWatchlistSheetBody" style="display:flex;flex-direction:column;gap:8px;max-height:58vh;overflow-y:auto;"></div>
        `;
        document.body.appendChild(wBackdrop);
        document.body.appendChild(wSheet);

        // 4. Mobile Home Feed Container (on index.html only)
        if (isHomeIndexPage() && !document.getElementById('mobileHomeFeed')) {
            const feed = document.createElement('section');
            feed.id = 'mobileHomeFeed';
            feed.className = 'mobile-home-feed';
            feed.innerHTML = `
                <a href="${buildPageHref('indices.html')}" class="m-market-strip" id="mMarketStrip">
                    <div class="m-idx-item">
                        <span class="m-idx-name">NIFTY</span>
                        <span class="m-idx-val" id="mNiftyVal">—</span>
                        <span class="m-idx-chg up" id="mNiftyChg"></span>
                    </div>
                    <div class="m-idx-sep"></div>
                    <div class="m-idx-item">
                        <span class="m-idx-name">SENSEX</span>
                        <span class="m-idx-val" id="mSensexVal">—</span>
                        <span class="m-idx-chg up" id="mSensexChg"></span>
                    </div>
                </a>
                <div class="m-tabs-bar" id="mTabsBar"></div>
                <div class="m-filter-wrap">
                    <div class="m-search-box">
                        <span style="color:#94a3b8;">🔍</span>
                        <input type="search" id="mSearchInput" placeholder="Search IPO by company name..." />
                    </div>
                    <div class="m-chips-row">
                        <div class="m-chip-group">
                            <button type="button" class="m-seg-chip active" id="mChipMainboard"><span class="m-chip-tick">✓</span> Mainboard</button>
                            <button type="button" class="m-seg-chip active" id="mChipSme"><span class="m-chip-tick">✓</span> SME</button>
                        </div>
                        <button type="button" class="m-sort-btn" id="mSortCycleBtn">⇅ Latest First</button>
                    </div>
                </div>
                <div class="m-cards-list" id="mCardsList">
                    <div style="text-align:center;padding:30px;color:#94a3b8;font-size:13px;">Loading live IPO feed...</div>
                </div>
            `;
            appBar.insertAdjacentElement('afterend', feed);
        }

        // 5. Bottom Navigation Bar
        const bottomShell = document.createElement('div');
        bottomShell.className = 'mobile-bottom-nav-shell';
        const isMarketActive = ['indices.html', 'indices-history.html', 'index-stocks.html', 'stock-detail.html', 'fii-dii-activity.html'].includes(fn);
        const isAccountActive = ['profile.html', 'my-demat-accounts.html', 'ipo-form-print.html', 'ipo-bid.html', 'help-support.html', 'privacy-policy.html', 'disclaimer.html'].includes(fn);
        const isAllotActive = fn === 'allotment-checker.html';
        const isHomeActive = isHomeIndexPage();

        bottomShell.innerHTML = `
            <nav class="mobile-bottom-nav">
                <a href="${buildPageHref('index.html')}" class="m-nav-item ${isHomeActive ? 'active' : ''}">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
                    <span>IPOs</span>
                </a>
                <a href="${buildPageHref('allotment-checker.html')}" class="m-nav-item ${isAllotActive ? 'active' : ''}">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
                    <span>Allotment</span>
                </a>
                <button type="button" class="m-nav-center-fab" id="mBottomWatchlistBtn">
                    <div class="m-fab-circle">
                        <span class="m-fab-count" id="mFabWatchlistCount">0</span>
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                    </div>
                    <span class="m-fab-label">Watchlist</span>
                </button>
                <button type="button" class="m-nav-item ${isMarketActive ? 'active' : ''}" id="mBottomMarketBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
                    <span>Market</span>
                </button>
                <a href="${buildPageHref('profile.html')}" class="m-nav-item ${isAccountActive ? 'active' : ''}">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    <span>Account</span>
                </a>
            </nav>
        `;
        main.appendChild(bottomShell);

        // Wire Listeners
        document.getElementById('mThemeToggleBtn')?.addEventListener('click', window.toggleLiveIpoTheme);
        document.getElementById('mDrawerOpenBtn')?.addEventListener('click', () => toggleMobileDrawer(true));
        document.getElementById('mDrawerCloseBtn')?.addEventListener('click', () => toggleMobileDrawer(false));
        drawerBackdrop.addEventListener('click', () => toggleMobileDrawer(false));
        document.getElementById('mBottomMarketBtn')?.addEventListener('click', () => toggleMarketSheet());
        document.getElementById('mSheetCloseBtn')?.addEventListener('click', () => toggleMarketSheet(false));
        sheetBackdrop.addEventListener('click', () => toggleMarketSheet(false));
        document.getElementById('mWatchlistSheetCloseBtn')?.addEventListener('click', () => toggleWatchlistSheet(false));
        wBackdrop.addEventListener('click', () => toggleWatchlistSheet(false));

        document.getElementById('mSearchFocusBtn')?.addEventListener('click', () => {
            if (!isHomeIndexPage()) {
                window.location.href = buildPageHref('index.html');
                return;
            }
            const inp = document.getElementById('mSearchInput');
            if (inp) {
                inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => inp.focus(), 180);
            }
        });

        document.getElementById('mBottomWatchlistBtn')?.addEventListener('click', () => {
            toggleWatchlistSheet(true);
        });

        if (isHomeIndexPage()) {
            const urlTab = (new URLSearchParams(window.location.search).get('tab') || '').toLowerCase();
            if (urlTab === 'watchlist') {
                setTimeout(() => toggleWatchlistSheet(true), 120);
            } else if (urlTab === 'listing-today' || TAB_ORDER.includes(urlTab)) {
                state.activeTab = urlTab === 'listing-today' ? 'listing' : urlTab;
            }
            let searchTimer = null;
            document.getElementById('mSearchInput')?.addEventListener('input', (e) => {
                const nextQ = (e.target.value || '').trim().toLowerCase();
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    state.search = nextQ;
                    state.lastSlideDir = 0;
                    if (state.masterMap) renderMobileHomeFeed(state.masterMap);
                }, 90);
            });
            document.getElementById('mChipMainboard')?.addEventListener('click', () => {
                state.showMainboard = !state.showMainboard;
                if (!state.showMainboard && !state.showSme) state.showSme = true;
                state.lastSlideDir = 0;
                syncFilterChips();
                if (state.masterMap) renderMobileHomeFeed(state.masterMap);
            });
            document.getElementById('mChipSme')?.addEventListener('click', () => {
                state.showSme = !state.showSme;
                if (!state.showSme && !state.showMainboard) state.showMainboard = true;
                state.lastSlideDir = 0;
                syncFilterChips();
                if (state.masterMap) renderMobileHomeFeed(state.masterMap);
            });
            document.getElementById('mSortCycleBtn')?.addEventListener('click', () => {
                state.sortIdx = (state.sortIdx + 1) % SORT_MODES.length;
                state.lastSlideDir = 0;
                const mode = SORT_MODES[state.sortIdx];
                const btn = document.getElementById('mSortCycleBtn');
                if (btn) btn.textContent = SORT_LABELS[mode];
                if (state.masterMap) renderMobileHomeFeed(state.masterMap);
            });
            attachHomeTabSwipeGestures();
            loadMobileMarketStrip();
        }

        syncWatchlistFabCount();
    }

    function switchMobileTab(nextTab, dirHint = 0) {
        if (!TAB_ORDER.includes(nextTab)) return;
        const prevIdx = TAB_ORDER.indexOf(state.activeTab);
        const nextIdx = TAB_ORDER.indexOf(nextTab);
        if (prevIdx === nextIdx) return;

        state.lastSlideDir = dirHint !== 0 ? dirHint : (nextIdx > prevIdx ? 1 : -1);
        state.activeTab = nextTab;
        if (state.masterMap) renderMobileHomeFeed(state.masterMap);

        // Keep active tab pill visible inside top bar
        const activeBtn = document.querySelector(`#mTabsBar .m-tab-btn[data-mtab="${nextTab}"]`);
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
            try { activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
        }

        // If user had scrolled far down the previous tab, bring the new tab back to top smoothly
        const feedEl = document.getElementById('mobileHomeFeed');
        if (feedEl && window.scrollY > 170) {
            window.scrollTo({ top: Math.max(0, feedEl.offsetTop - 52), behavior: 'auto' });
        }
    }
    window.LiveIpoSwitchMobileTab = switchMobileTab;

    function attachHomeTabSwipeGestures() {
        const swipeZone = document.getElementById('mCardsList');
        if (!swipeZone || swipeZone._swipeBound) return;
        swipeZone._swipeBound = true;

        const isBlockedTarget = (el) => {
            if (!el || !el.closest) return false;
            return Boolean(el.closest('input, textarea, select, .mobile-drawer, .mobile-market-sheet, .liveipo-share-modal-backdrop, .auth-modal-overlay'));
        };

        let active = false;
        let startX = 0;
        let startY = 0;
        let lockedAxis = ''; // 'h' | 'v' | ''
        let lastDx = 0;
        let startTime = 0;
        let isMouseDrag = false;

        const resetDragVisual = () => {
            swipeZone.style.transition = 'transform 180ms ease-out';
            swipeZone.style.transform = '';
            setTimeout(() => {
                if (swipeZone) swipeZone.style.transition = '';
            }, 200);
        };

        const finishSwipe = (dx, dy, elapsed) => {
            if (!active) return;
            active = false;
            const threshold = isMouseDrag ? 70 : 48;
            const fastFlick = !isMouseDrag && elapsed < 260 && Math.abs(dx) >= 32;
            const horizontalWin = lockedAxis === 'h' || (Math.abs(dx) > Math.abs(dy) * 1.35 && Math.abs(dy) < 95);

            resetDragVisual();

            if (horizontalWin && (Math.abs(dx) >= threshold || fastFlick)) {
                const curIdx = TAB_ORDER.indexOf(state.activeTab);
                const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
                if (nextIdx >= 0 && nextIdx < TAB_ORDER.length) {
                    state.suppressNextCardClick = true;
                    setTimeout(() => { state.suppressNextCardClick = false; }, 350);
                    switchMobileTab(TAB_ORDER[nextIdx], dx < 0 ? 1 : -1);
                }
            }
            lockedAxis = '';
            lastDx = 0;
            isMouseDrag = false;
        };

        // Native Touch Events (Android APK + Mobile Browsers)
        swipeZone.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1 || isBlockedTarget(e.target)) return;
            active = true;
            isMouseDrag = false;
            lockedAxis = '';
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            lastDx = 0;
            startTime = Date.now();
            swipeZone.style.transition = '';
        }, { passive: true });

        swipeZone.addEventListener('touchmove', (e) => {
            if (!active || isMouseDrag || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - startX;
            const dy = e.touches[0].clientY - startY;
            lastDx = dx;

            if (!lockedAxis) {
                if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
                    lockedAxis = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'h' : 'v';
                }
            }
            if (lockedAxis === 'h') {
                const curIdx = TAB_ORDER.indexOf(state.activeTab);
                const atEdge = (dx > 0 && curIdx === 0) || (dx < 0 && curIdx === TAB_ORDER.length - 1);
                const damp = atEdge ? 0.16 : 0.32;
                const shift = Math.max(-52, Math.min(52, dx * damp));
                swipeZone.style.transform = `translate3d(${shift}px, 0, 0)`;
            }
        }, { passive: true });

        swipeZone.addEventListener('touchend', (e) => {
            if (!active || isMouseDrag) return;
            const t = (e.changedTouches && e.changedTouches[0]) || null;
            const dx = t ? t.clientX - startX : lastDx;
            const dy = t ? t.clientY - startY : 0;
            finishSwipe(dx, dy, Date.now() - startTime);
        }, { passive: true });

        swipeZone.addEventListener('touchcancel', () => {
            active = false;
            lockedAxis = '';
            lastDx = 0;
            resetDragVisual();
        }, { passive: true });

        // Light Mouse Drag support for PC Mobile Preview Simulator (never steals clicks or button taps)
        swipeZone.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || isBlockedTarget(e.target) || e.target.closest('button, a')) return;
            active = true;
            isMouseDrag = true;
            lockedAxis = '';
            startX = e.clientX;
            startY = e.clientY;
            lastDx = 0;
            startTime = Date.now();
        });
        window.addEventListener('mousemove', (e) => {
            if (!active || !isMouseDrag) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            lastDx = dx;
            if (!lockedAxis && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
                lockedAxis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'h' : 'v';
            }
            if (lockedAxis === 'h') {
                const curIdx = TAB_ORDER.indexOf(state.activeTab);
                const atEdge = (dx > 0 && curIdx === 0) || (dx < 0 && curIdx === TAB_ORDER.length - 1);
                const shift = Math.max(-46, Math.min(46, dx * (atEdge ? 0.14 : 0.28)));
                swipeZone.style.transform = `translate3d(${shift}px, 0, 0)`;
            }
        });
        window.addEventListener('mouseup', (e) => {
            if (!active || !isMouseDrag) return;
            finishSwipe(e.clientX - startX, e.clientY - startY, Date.now() - startTime);
        });

        // Prevent accidental card open right after finishing a horizontal swipe
        swipeZone.addEventListener('click', (e) => {
            if (state.suppressNextCardClick) {
                e.preventDefault();
                e.stopPropagation();
                state.suppressNextCardClick = false;
            }
        }, true);
    }

    function syncFilterChips() {
        document.getElementById('mChipMainboard')?.classList.toggle('active', state.showMainboard);
        document.getElementById('mChipSme')?.classList.toggle('active', state.showSme);
    }

    function applyMarketStripItems(list) {
        if (!Array.isArray(list) || list.length === 0) return false;
        const nifty = list.find(i => /nifty\s*50/i.test(i.name || '')) || list[0];
        const sensex = list.find(i => /sensex/i.test(i.name || '')) || list[1];
        const setIdx = (valId, chgId, item) => {
            const vEl = document.getElementById(valId);
            const cEl = document.getElementById(chgId);
            if (!item || !vEl || !cEl) return;
            vEl.textContent = Number(item.ltp || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const pct = Number(item.percentChange || 0);
            cEl.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
            cEl.className = `m-idx-chg ${pct >= 0 ? 'up' : 'down'}`;
        };
        setIdx('mNiftyVal', 'mNiftyChg', nifty);
        setIdx('mSensexVal', 'mSensexChg', sensex);
        return true;
    }

    async function loadMobileMarketStrip() {
        // 1. Instant 0ms render from localStorage cache so strip never looks empty on startup
        try {
            const cached = JSON.parse(localStorage.getItem(INDICES_CACHE_KEY) || 'null');
            if (Array.isArray(cached) && cached.length > 0) {
                applyMarketStripItems(cached);
            }
        } catch (_) {}

        if (state.indicesLoaded) return;
        const urls = [
            `indices-data.json?t=${Date.now()}`,
            `https://mehul2687.github.io/live-ipo-website/indices-data.json?t=${Date.now()}`,
            `https://raw.githubusercontent.com/mehul2687/live-ipo-website/main/indices-data.json`
        ];
        for (const u of urls) {
            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
            try {
                const res = await fetch(u, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
                if (!res || !res.ok) continue;
                const data = await res.json();
                const list = Array.isArray(data) ? data : (data.indices || []);
                if (applyMarketStripItems(list)) {
                    try { localStorage.setItem(INDICES_CACHE_KEY, JSON.stringify(list.slice(0, 10))); } catch (_) {}
                    state.indicesLoaded = true;
                    return;
                }
            } catch (_) {
            } finally {
                if (timer) clearTimeout(timer);
            }
        }
    }

    function resolveCleanIpoLogoUrl(url) {
        const raw = String(url || '').trim();
        if (!raw) return '';
        if (raw.includes('_next/image/?url=')) {
            try {
                const u = new URL(raw);
                const inner = u.searchParams.get('url');
                if (inner) return inner;
            } catch (_) {}
        }
        return raw;
    }

    function escapeMobileHtml(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function formatShortRange(openStr, closeStr) {
        if (!openStr || !closeStr) return 'Dates TBA';
        const d1 = new Date(openStr + 'T00:00:00');
        const d2 = new Date(closeStr + 'T00:00:00');
        if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return `${openStr} – ${closeStr}`;
        const f1 = d1.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const f2 = d2.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        return `${f1} – ${f2}`;
    }

    function formatCardDate(iso) {
        if (!iso) return 'TBA';
        const d = new Date(iso + 'T00:00:00');
        if (Number.isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function compactIssueCr(rawSize) {
        const s = String(rawSize || '').trim();
        if (!s) return 'TBA';
        const m = s.match(/₹\s*([\d,\.]+\s*Cr)/i);
        return m ? `₹${m[1]}` : s;
    }

    function computeSubscriptionVal(ipo) {
        let off = 0, app = 0;
        if (Array.isArray(ipo.subShares)) {
            ipo.subShares.forEach(r => {
                if (r.cat !== 'B-NII(₹10L+)' && r.cat !== 'S-NII(₹2-10L)') {
                    off += Number(r.off) || 0;
                    app += Number(r.app) || 0;
                }
            });
        }
        return off > 0 ? app / off : 0;
    }

    function classifyIpoBucket(ipo) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const parseD = (s) => {
            if (!s) return null;
            const d = new Date(s + 'T00:00:00');
            return Number.isNaN(d.getTime()) ? null : d;
        };
        const o = parseD(ipo.openDate);
        const c = parseD(ipo.closeDate);
        const l = parseD(ipo.listingDate);
        if (o && today < o) return 'upcoming';
        if (o && c && today >= o && today <= c) return 'live';
        if (l && l.getTime() === today.getTime()) return 'listing';
        if (l && today > l) return 'closed';
        return 'allotment';
    }

    function fmtInr2(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return '';
        return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function fmtProfitSigned(val) {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n)) return '—';
        return (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN');
    }

    function buildMobileExchRowHtml(label, priceVal, pctVal, decimals) {
        const formatted = fmtInr2(priceVal);
        if (!formatted) return '';
        let pctHtml = '';
        if (pctVal !== null && pctVal !== undefined && Number.isFinite(Number(pctVal))) {
            const p = Number(pctVal);
            const sign = p > 0 ? '+' : '';
            const cls = p > 0 ? 'm-val-green' : (p < 0 ? 'm-val-red' : 'm-val-muted');
            pctHtml = ` <span class="m-exch-pct ${cls}">(${sign}${p.toFixed(decimals)}%)</span>`;
        }
        return `<div class="m-exch-row"><span class="m-exch-tag">${escapeMobileHtml(label)}:</span> <span class="m-exch-px">₹${formatted}</span>${pctHtml}</div>`;
    }

    function getExchangeAllowFlags(ipo, overrideNse, overrideBse) {
        const listAtUpper = String(ipo.listingAt || 'BSE, NSE').toUpperCase();
        return {
            allowNse: listAtUpper.includes('NSE') || Boolean(ipo.nseCode) || Number(ipo.listingPriceNse) > 0 || Number(overrideNse) > 0,
            allowBse: listAtUpper.includes('BSE') || Boolean(ipo.bseCode) || Number(ipo.listingPriceBse) > 0 || Number(overrideBse) > 0
        };
    }

    function computeListingCardData(ipo, cutOff, lotRaw, retLots, shniLots, overrideNse, overrideBse) {
        const { allowNse, allowBse } = getExchangeAllowFlags(ipo, overrideNse, overrideBse);
        const nseList = allowNse ? (Number(overrideNse) || Number(ipo.listingPriceNse) || 0) : 0;
        const bseList = allowBse ? (Number(overrideBse) || Number(ipo.listingPriceBse) || 0) : 0;
        const primaryListPx = nseList > 0 ? nseList : (bseList > 0 ? bseList : 0);
        const nsePct = (cutOff > 0 && nseList > 0) ? ((nseList - cutOff) / cutOff) * 100 : null;
        const bsePct = (cutOff > 0 && bseList > 0) ? ((bseList - cutOff) / cutOff) * 100 : null;

        const rows = [];
        const plainLines = [];
        if (nseList > 0) {
            rows.push(buildMobileExchRowHtml('NSE', nseList, nsePct, 1));
            plainLines.push(`NSE: ₹${fmtInr2(nseList)}${nsePct !== null ? ` (${nsePct > 0 ? '+' : ''}${nsePct.toFixed(1)}%)` : ''}`);
        }
        if (bseList > 0) {
            rows.push(buildMobileExchRowHtml('BSE', bseList, bsePct, 1));
            plainLines.push(`BSE: ₹${fmtInr2(bseList)}${bsePct !== null ? ` (${bsePct > 0 ? '+' : ''}${bsePct.toFixed(1)}%)` : ''}`);
        }

        let indProfit = null;
        let hniProfit = null;
        let profitTone = 'muted';
        if (primaryListPx > 0 && cutOff > 0 && lotRaw > 0) {
            const diff = primaryListPx - cutOff;
            indProfit = Math.round(diff * lotRaw * retLots);
            hniProfit = Math.round(diff * lotRaw * shniLots);
            profitTone = diff >= 0 ? 'green' : 'red';
        }

        return {
            allowNse,
            allowBse,
            nseList,
            bseList,
            primaryListPx,
            rowsHtml: rows.length > 0 ? rows.join('') : '<div class="m-exch-row"><span class="m-val-muted">Awaiting</span></div>',
            plainLines,
            indProfit,
            hniProfit,
            indProfitText: indProfit !== null ? fmtProfitSigned(indProfit) : '—',
            hniProfitText: hniProfit !== null ? fmtProfitSigned(hniProfit) : '—',
            profitTone
        };
    }

    function buildCurrentPriceBoxHtml(quoteEntry) {
        if (!quoteEntry) return '<div class="m-exch-row"><span class="m-val-muted">Loading...</span></div>';
        const rows = [];
        if (quoteEntry.nseQ && quoteEntry.nseQ.price > 0) {
            rows.push(buildMobileExchRowHtml('NSE', quoteEntry.nseQ.price, quoteEntry.nseQ.pct, 2));
        }
        if (quoteEntry.bseQ && quoteEntry.bseQ.price > 0) {
            rows.push(buildMobileExchRowHtml('BSE', quoteEntry.bseQ.price, quoteEntry.bseQ.pct, 2));
        }
        return rows.length > 0 ? rows.join('') : '<div class="m-exch-row"><span class="m-val-muted">—</span></div>';
    }

    function buildOverallReturnPillHtml(quoteEntry, cutOff) {
        if (!quoteEntry || !(cutOff > 0)) return '';
        const px = (quoteEntry.nseQ && quoteEntry.nseQ.price > 0)
            ? quoteEntry.nseQ.price
            : ((quoteEntry.bseQ && quoteEntry.bseQ.price > 0) ? quoteEntry.bseQ.price : 0);
        if (!(px > 0)) return '';
        const overallPct = ((px - cutOff) / cutOff) * 100;
        const sign = overallPct > 0 ? '+' : '';
        const cls = overallPct >= 0 ? 'up' : 'down';
        return `<span class="m-overall-pill ${cls}">vs Issue: ${sign}${overallPct.toFixed(1)}%</span>`;
    }

    function parseMcFeedMobile(resJson, expectedIsin, expectedCode, codeField) {
        if (!resJson || String(resJson.code) !== '200' || !resJson.data) return null;
        const d = resJson.data;
        const price = parseFloat(d.pricecurrent);
        if (!Number.isFinite(price) || price <= 0) return null;
        if (expectedIsin && d.isinid && String(d.isinid).toUpperCase() !== String(expectedIsin).toUpperCase()) return null;
        if (expectedCode && d[codeField] && String(d[codeField]).toUpperCase() !== String(expectedCode).toUpperCase()) return null;
        const pct = parseFloat(d.pricepercentchange);
        const opn = parseFloat(d.OPN);
        return {
            price,
            pct: Number.isFinite(pct) ? pct : null,
            opn: Number.isFinite(opn) ? opn : 0,
            prevdate: d.PREVDATE || '',
            clMaxDt: d.clMaxDt || '',
            lastupd: d.lastupd || ''
        };
    }

    async function fetchMcWithTimeout(url, ms = 4500) {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
        try {
            const res = await fetch(url, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
            if (!res || !res.ok) return null;
            return await res.json();
        } catch (_) {
            return null;
        } finally {
            if (tid) clearTimeout(tid);
        }
    }

    async function resolveMcScIdMobile(ipo) {
        if (ipo.mcScId) return String(ipo.mcScId).trim();
        const queries = [ipo.isinCode, ipo.nseCode, ipo.bseCode].map(v => String(v || '').trim()).filter(Boolean);
        for (const q of queries) {
            const data = await fetchMcWithTimeout(`https://www.moneycontrol.com/mccode/common/autosuggestion_solr.php?classic=true&query=${encodeURIComponent(q)}&type=1&format=json`, 3800);
            if (!Array.isArray(data)) continue;
            const hits = data.filter(x => x && x.sc_id && x.sc_id !== '0');
            if (hits.length > 0) {
                const match = hits.find(h => String(h.pdt_dis_nm || '').toUpperCase().includes(q.toUpperCase()));
                return String((match || hits[0]).sc_id).trim();
            }
        }
        return '';
    }

    function applyQuoteToCardDom(ipo, entry) {
        const id = String(ipo.id || '');
        const card = document.querySelector(`.mobile-ipo-card[data-live-id="${CSS.escape ? CSS.escape(id) : id}"]`);
        if (!card) return;

        const currSlot = card.querySelector('.m-curr-price-slot');
        if (currSlot) currSlot.innerHTML = buildCurrentPriceBoxHtml(entry);

        const isSme = String(ipo.type || '').toLowerCase().includes('sme');
        const cutOff = Number(ipo.cutOff) || Number(String(ipo.priceBand || '').split(/to|-/i).pop()?.replace(/[^\d.]/g, '')) || 0;
        const lotRaw = Number(ipo.lotRaw) || Number(String(ipo.lotSize || '').replace(/[^\d]/g, '')) || 0;
        const customLots = Array.isArray(ipo.customLots) ? ipo.customLots : [];
        const retLots = customLots.find(l => /retail/i.test(l.app))?.lot || 1;
        const shniLots = customLots.find(l => /small\s*hni/i.test(l.app))?.lot || (isSme ? 3 : 14);

        const ovSlot = card.querySelector('.m-overall-ret-slot');
        if (ovSlot) ovSlot.innerHTML = buildOverallReturnPillHtml(entry, cutOff);

        // Listing Day Open fallback if listingPriceNse/Bse not saved yet
        let ovNse = 0;
        let ovBse = 0;
        if (entry && entry.nseQ && !(Number(ipo.listingPriceNse) > 0) && entry.nseQ.opn > 0) {
            const updDate = entry.nseQ.lastupd.slice(0, 10);
            if (!entry.nseQ.prevdate || (updDate && ipo.listingDate && updDate === ipo.listingDate) || (entry.nseQ.clMaxDt && updDate && entry.nseQ.clMaxDt === updDate)) {
                ovNse = entry.nseQ.opn;
            }
        }
        if (entry && entry.bseQ && !(Number(ipo.listingPriceBse) > 0) && entry.bseQ.opn > 0) {
            const updDate = entry.bseQ.lastupd.slice(0, 10);
            if (!entry.bseQ.prevdate || (updDate && ipo.listingDate && updDate === ipo.listingDate) || (entry.bseQ.clMaxDt && updDate && entry.bseQ.clMaxDt === updDate)) {
                ovBse = entry.bseQ.opn;
            }
        }
        if (ovNse > 0 || ovBse > 0) {
            const lm = computeListingCardData(ipo, cutOff, lotRaw, retLots, shniLots, ovNse, ovBse);
            const listSlot = card.querySelector('.m-list-price-slot');
            if (listSlot) listSlot.innerHTML = lm.rowsHtml;
            const toneCls = lm.profitTone === 'green' ? 'm-val-green' : (lm.profitTone === 'red' ? 'm-val-red' : 'm-val-muted');
            const indSlot = card.querySelector('.m-ind-profit-slot');
            const hniSlot = card.querySelector('.m-hni-profit-slot');
            if (indSlot) indSlot.innerHTML = `<span class="${toneCls}">${escapeMobileHtml(lm.indProfitText)}</span>`;
            if (hniSlot) hniSlot.innerHTML = `<span class="${toneCls}">${escapeMobileHtml(lm.hniProfitText)}</span>`;
        }
    }

    function drainMobileLiveQueue(gen) {
        while (state.liveInFlight < 3 && state.liveQueue.length > 0) {
            if (gen !== state.liveRenderGen) return;
            const id = state.liveQueue.shift();
            const ipo = state.masterMap && state.masterMap[id];
            if (!ipo) continue;
            state.liveInFlight++;
            (async () => {
                try {
                    const cached = state.liveQuoteCache[id];
                    const ttl = cached && cached.missed ? 300000 : 60000;
                    if (cached && (Date.now() - cached.ts) < ttl) {
                        if (gen === state.liveRenderGen) applyQuoteToCardDom(ipo, cached);
                        return;
                    }
                    const scId = (cached && cached.scId) || await resolveMcScIdMobile(ipo);
                    if (!scId) {
                        const miss = { ts: Date.now(), scId: '', nseQ: null, bseQ: null, missed: true };
                        state.liveQuoteCache[id] = miss;
                        if (gen === state.liveRenderGen) applyQuoteToCardDom(ipo, miss);
                        return;
                    }
                    const { allowNse, allowBse } = getExchangeAllowFlags(ipo, 0, 0);
                    const ts = Date.now();
                    const [nseRaw, bseRaw] = await Promise.all([
                        allowNse ? fetchMcWithTimeout(`https://priceapi.moneycontrol.com/pricefeed/nse/equitycash/${encodeURIComponent(scId)}?_=${ts}`, 4500) : Promise.resolve(null),
                        allowBse ? fetchMcWithTimeout(`https://priceapi.moneycontrol.com/pricefeed/bse/equitycash/${encodeURIComponent(scId)}?_=${ts}`, 4500) : Promise.resolve(null)
                    ]);
                    const nseQ = parseMcFeedMobile(nseRaw, ipo.isinCode, ipo.nseCode, 'NSEID');
                    const bseQ = parseMcFeedMobile(bseRaw, ipo.isinCode, ipo.bseCode, 'BSEID');
                    const entry = { ts: Date.now(), scId, nseQ, bseQ, missed: !(nseQ || bseQ) };
                    state.liveQuoteCache[id] = entry;
                    if (gen === state.liveRenderGen) applyQuoteToCardDom(ipo, entry);
                } finally {
                    state.liveInFlight--;
                    if (gen === state.liveRenderGen) drainMobileLiveQueue(gen);
                }
            })();
        }
    }

    function setupMobileCurrentPriceLoader(cardsList) {
        if (state.liveObserver) {
            state.liveObserver.disconnect();
            state.liveObserver = null;
        }
        state.liveRenderGen++;
        state.liveQueue = [];
        state.liveQueuedIds = new Set();
        if (state.activeTab !== 'listing' && state.activeTab !== 'closed') return;

        const gen = state.liveRenderGen;
        const cards = Array.from(cardsList.querySelectorAll('.mobile-ipo-card[data-live-id]'));
        if (cards.length === 0) return;

        const enqueueId = (id) => {
            if (!id || state.liveQueuedIds.has(id)) return;
            state.liveQueuedIds.add(id);
            state.liveQueue.push(id);
            drainMobileLiveQueue(gen);
        };

        const uncached = [];
        for (const card of cards) {
            const id = card.getAttribute('data-live-id') || '';
            const ipo = state.masterMap && state.masterMap[id];
            if (!ipo) continue;
            const cached = state.liveQuoteCache[id];
            const ttl = cached && cached.missed ? 300000 : 60000;
            if (cached && (Date.now() - cached.ts) < ttl) {
                applyQuoteToCardDom(ipo, cached);
            } else {
                uncached.push(card);
            }
        }
        if (uncached.length === 0) return;

        if (typeof IntersectionObserver === 'function') {
            state.liveObserver = new IntersectionObserver((entries) => {
                if (gen !== state.liveRenderGen) return;
                entries.forEach(en => {
                    if (en.isIntersecting) {
                        const cid = en.target.getAttribute('data-live-id') || '';
                        state.liveObserver.unobserve(en.target);
                        enqueueId(cid);
                    }
                });
            }, { rootMargin: '160px 0px' });
            uncached.forEach(c => state.liveObserver.observe(c));
        } else {
            uncached.slice(0, 8).forEach(c => enqueueId(c.getAttribute('data-live-id') || ''));
        }
    }

    function isAllotmentTodayPendingMobile(ipo) {
        if (!ipo || ipo.isAllotmentOut === true || !ipo.allotmentDate) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const s = String(ipo.allotmentDate).trim();
        const a = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
        if (Number.isNaN(a.getTime())) return false;
        a.setHours(0, 0, 0, 0);
        if (a.getTime() !== today.getTime()) return false;
        if (ipo.listingDate) {
            const ls = String(ipo.listingDate).trim();
            const l = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ls) ? `${ls}T00:00:00` : ls);
            if (!Number.isNaN(l.getTime())) {
                l.setHours(0, 0, 0, 0);
                if (today >= l) return false;
            }
        }
        return true;
    }

    function getMobileCardMetrics(ipo) {
        const id = String(ipo.id || '');
        const cleanTitle = String(ipo.name || id).replace(/\s+Details$/i, '').trim();
        const isSme = String(ipo.type || '').toLowerCase().includes('sme');
        const exchText = isSme ? (ipo.listingAt || 'NSE SME') : (ipo.listingAt ? ipo.listingAt.replace(/,\s*/g, ' • ') : 'Mainboard');
        const bucket = classifyIpoBucket(ipo);
        let st = { cls: 'listed', label: 'Listed' };
        if (bucket === 'live') st = { cls: 'live', label: 'Live' };
        else if (bucket === 'upcoming') st = { cls: 'upcoming', label: 'Upcoming' };
        else if (bucket === 'listing') st = { cls: 'listing', label: 'Listing Today' };
        else if (bucket === 'allotment') {
            if (ipo.isAllotmentOut === true) {
                st = { cls: 'allotment', label: 'Allotment Out' };
            } else if (isAllotmentTodayPendingMobile(ipo)) {
                st = { cls: 'allot-today', label: 'Allotment Today' };
            } else {
                st = { cls: 'waiting', label: 'Waiting' };
            }
        }

        const cutOff = Number(ipo.cutOff) || Number(String(ipo.priceBand || '').split(/to|-/i).pop()?.replace(/[^\d.]/g, '')) || 0;
        const lotRaw = Number(ipo.lotRaw) || Number(String(ipo.lotSize || '').replace(/[^\d]/g, '')) || 0;
        const gmpNum = Number(String(ipo.gmp || '').replace(/[^\d.-]/g, ''));
        const hasGmp = ipo.gmp !== '' && ipo.gmp !== null && ipo.gmp !== undefined && !Number.isNaN(gmpNum);

        const customLots = Array.isArray(ipo.customLots) ? ipo.customLots : [];
        const retLots = customLots.find(l => /retail/i.test(l.app))?.lot || 1;
        const shniLots = customLots.find(l => /small\s*hni/i.test(l.app))?.lot || (isSme ? 3 : 14);

        const isListedBucket = (bucket === 'listing' || bucket === 'closed');
        let indProfitText = '—';
        let hniProfitText = '—';
        let profitTone = 'muted';
        let plainUnlisted = cutOff > 0 ? `₹${cutOff} (0.0%)` : 'Awaiting';
        let listingLinesHtml = '';
        let listingPlainText = '';
        let currentPlainText = '';
        let currentLinesHtml = '';

        if (isListedBucket) {
            const cachedQ = state.liveQuoteCache[id];
            const ovNse = (cachedQ && cachedQ.nseQ && !(Number(ipo.listingPriceNse) > 0) && cachedQ.nseQ.opn > 0) ? cachedQ.nseQ.opn : 0;
            const ovBse = (cachedQ && cachedQ.bseQ && !(Number(ipo.listingPriceBse) > 0) && cachedQ.bseQ.opn > 0) ? cachedQ.bseQ.opn : 0;
            const lm = computeListingCardData(ipo, cutOff, lotRaw, retLots, shniLots, ovNse, ovBse);
            indProfitText = lm.indProfitText;
            hniProfitText = lm.hniProfitText;
            profitTone = lm.profitTone;
            listingLinesHtml = lm.rowsHtml;
            listingPlainText = lm.plainLines.join(' | ') || 'Awaiting';
            plainUnlisted = listingPlainText;
            if (cachedQ && (cachedQ.nseQ?.price > 0 || cachedQ.bseQ?.price > 0)) {
                const cParts = [];
                if (cachedQ.nseQ?.price > 0) {
                    const p = cachedQ.nseQ.pct;
                    cParts.push(`NSE: ₹${fmtInr2(cachedQ.nseQ.price)}${p !== null ? ` (${p > 0 ? '+' : ''}${p.toFixed(2)}%)` : ''}`);
                }
                if (cachedQ.bseQ?.price > 0) {
                    const p = cachedQ.bseQ.pct;
                    cParts.push(`BSE: ₹${fmtInr2(cachedQ.bseQ.price)}${p !== null ? ` (${p > 0 ? '+' : ''}${p.toFixed(2)}%)` : ''}`);
                }
                currentPlainText = cParts.join(' | ');
                currentLinesHtml = buildCurrentPriceBoxHtml(cachedQ);
            }
        } else if (hasGmp && cutOff > 0 && lotRaw > 0) {
            const estP = cutOff + gmpNum;
            const pct = ((gmpNum / cutOff) * 100).toFixed(1);
            const sign = gmpNum >= 0 ? '+' : '';
            profitTone = gmpNum >= 0 ? 'green' : 'red';
            const indP = Math.round(gmpNum * lotRaw * retLots);
            const hniP = Math.round(gmpNum * lotRaw * shniLots);
            plainUnlisted = `₹${estP.toLocaleString('en-IN')} (${sign}${pct}%)`;
            indProfitText = fmtProfitSigned(indP);
            hniProfitText = fmtProfitSigned(hniP);
        }

        const subVal = computeSubscriptionVal(ipo);
        const subStr = subVal > 0 ? `${subVal.toFixed(2)}x` : '0.00x';
        const offerStr = ipo.priceBand ? `₹${String(ipo.priceBand).replace(/₹/g, '').replace(/\s+to\s+/i, '–')}` : (cutOff ? `₹${cutOff}` : 'TBA');
        const dateRange = formatShortRange(ipo.openDate, ipo.closeDate);
        const issueCr = compactIssueCr(ipo.totalSize);
        const allotDate = formatCardDate(ipo.allotmentDate);
        const listDate = formatCardDate(ipo.listingDate);
        const typeLabel = isSme ? 'SME IPO' : 'Mainboard IPO';

        return {
            id, cleanTitle, isSme, typeLabel, exchText, bucket, st, isListedBucket,
            cutOff, lotRaw, hasGmp, gmpNum, profitTone,
            indProfitText, hniProfitText, plainUnlisted,
            listingLinesHtml, listingPlainText, currentLinesHtml, currentPlainText,
            subVal, subStr, offerStr, dateRange, issueCr, allotDate, listDate
        };
    }

    async function fallbackEnsureHtml2Canvas() {
        const utils = window.LiveIpoSharePosterUtils;
        if (utils && typeof utils.ensureHtml2CanvasAvailable === 'function') {
            return utils.ensureHtml2CanvasAvailable();
        }
        if (typeof window.html2canvas === 'function') return true;
        return new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
            s.async = true;
            const t = setTimeout(() => resolve(typeof window.html2canvas === 'function'), 10000);
            s.onload = () => { clearTimeout(t); resolve(typeof window.html2canvas === 'function'); };
            s.onerror = () => { clearTimeout(t); resolve(false); };
            (document.head || document.documentElement).appendChild(s);
        });
    }

    async function shareMobileIpo(ipoId, evt, btnEl) {
        if (evt) { evt.preventDefault(); evt.stopPropagation(); }
        const master = state.masterMap || window.__LIVEIPO_MASTER_IPOS__ || {};
        const ipo = master[String(ipoId || '')];
        if (!ipo) {
            showMobileToast('IPO details not loaded yet.');
            return;
        }

        const origBtnHtml = btnEl ? btnEl.innerHTML : '';
        if (btnEl) {
            btnEl.innerHTML = '⏳';
            btnEl.disabled = true;
        }

        const m = getMobileCardMetrics(ipo);
        const shareUrl = `https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(m.id)}`;
        const shareLines = m.isListedBucket
            ? [
                `📊 ${m.cleanTitle} (${m.typeLabel})`,
                `📅 Listed: ${m.listDate}  •  💰 Issue: ${m.offerStr}  •  📦 Lot: ${m.lotRaw || 'TBA'}`,
                `🏁 Listing Price: ${m.listingPlainText}`,
                ...(m.currentPlainText ? [`📈 Current Price: ${m.currentPlainText}`] : []),
                `💰 Profit (IND): ${m.indProfitText}  •  Profit (sHNI): ${m.hniProfitText}`,
                `👉 Track Live on Live IPO Portal: ${shareUrl}`
            ]
            : [
                `📊 ${m.cleanTitle} (${m.typeLabel})`,
                `📅 ${m.dateRange}  •  💰 Offer: ${m.offerStr}  •  📦 Lot: ${m.lotRaw || 'TBA'}`,
                `📈 Subscribed: ${m.subStr}  •  Unlisted Price: ${m.plainUnlisted}`,
                `👉 Track Live on Live IPO Portal: ${shareUrl}`
            ];
        const shareText = shareLines.join('\n');

        let posterHost = null;
        try {
            const ready = await fallbackEnsureHtml2Canvas();
            if (!ready) {
                showMobileToast('Unable to load HD image generator. Check internet.');
                return;
            }

            const utils = window.LiveIpoSharePosterUtils || {};
            const toB64 = typeof utils.convertImageUrlToBase64 === 'function' ? utils.convertImageUrlToBase64 : async () => null;
            const rawLogo = resolveCleanIpoLogoUrl(ipo.logo);
            let companyLogoSrc = '';
            if (rawLogo.startsWith('data:image/')) {
                companyLogoSrc = rawLogo;
            } else if (rawLogo.startsWith('http://') || rawLogo.startsWith('https://')) {
                const converted = await toB64(rawLogo).catch(() => null);
                if (converted) companyLogoSrc = converted;
            }

            const rawBrandUrl = new URL('liveipo-logo.jpg', window.location.href).href;
            let brandLogoSrc = await toB64(rawBrandUrl).catch(() => null);
            if (!brandLogoSrc) brandLogoSrc = rawBrandUrl;

            const fallbackCode = escapeMobileHtml(m.id.slice(0, 4) || m.cleanTitle.slice(0, 3).toUpperCase());
            const companyLogoHtml = companyLogoSrc
                ? `<img src="${escapeMobileHtml(companyLogoSrc)}" alt="${escapeMobileHtml(m.cleanTitle)}" style="max-height:46px;max-width:94px;width:auto;height:auto;display:block;object-fit:contain;" />`
                : `<span style="font-size:14px;font-weight:800;color:#0f172a;letter-spacing:0.4px;">${fallbackCode}</span>`;

            const stBgMap = {
                live: '#dc2626',
                upcoming: '#d97706',
                allotment: '#16a34a',
                waiting: '#ea580c',
                listing: '#0284c7',
                listed: '#475569'
            };
            const stPillBg = stBgMap[m.st.cls] || '#0284c7';
            const toneColor = m.profitTone === 'green' ? '#16a34a' : (m.profitTone === 'red' ? '#dc2626' : '#64748b');

            const metaParts = [];
            if (m.offerStr && m.offerStr !== 'TBA') metaParts.push(`Price: ${m.offerStr}`);
            if (m.dateRange && m.dateRange !== 'Dates TBA') metaParts.push(`Dates: ${m.dateRange}`);
            const metaLine = metaParts.join('  •  ');

            const posterWidth = 860;
            posterHost = document.createElement('div');
            posterHost.className = 'liveipo-share-export-stage';
            posterHost.style.cssText = `
                position: fixed;
                left: -99999px;
                top: 0;
                width: ${posterWidth}px;
                background: #ffffff;
                color: #0f172a;
                z-index: -1;
                pointer-events: none;
                font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            `;

            posterHost.innerHTML = `
                <div id="mobileCardPosterRoot" style="width:${posterWidth}px;background:#ffffff;border:1.5px solid #cbd5e1;border-radius:16px;overflow:hidden;box-sizing:border-box;-webkit-font-smoothing:antialiased;">
                    <div style="background:linear-gradient(135deg,#09152b 0%,#172a4f 55%,#0f172a 100%);color:#ffffff;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;border-bottom:3px solid #38bdf8;box-sizing:border-box;">
                        <div style="flex:0 0 auto;min-width:60px;max-width:116px;height:54px;background:#ffffff;padding:4px 8px;border-radius:11px;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;">
                            ${companyLogoHtml}
                        </div>
                        <div style="flex:1 1 auto;text-align:center;min-width:0;padding:0 6px;">
                            <div style="display:flex;align-items:center;justify-content:center;gap:9px;flex-wrap:wrap;">
                                <span style="font-size:21px;font-weight:800;color:#ffffff;letter-spacing:-0.25px;line-height:1.25;">${escapeMobileHtml(m.cleanTitle)}</span>
                                <span style="background:${m.isSme ? 'linear-gradient(135deg,#9333ea 0%,#7e22ce 100%)' : 'linear-gradient(135deg,#0284c7 0%,#0ea5e9 100%)'};color:#ffffff;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:800;white-space:nowrap;">${escapeMobileHtml(m.typeLabel)}</span>
                            </div>
                            ${metaLine ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:6px;font-weight:600;">${escapeMobileHtml(metaLine)}</div>` : ''}
                        </div>
                        <div style="flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
                            <span style="background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.28);color:#e2e8f0;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;">${escapeMobileHtml(m.exchText)}</span>
                            <span style="background:${stPillBg};color:#ffffff;padding:4px 12px;border-radius:999px;font-size:11.5px;font-weight:800;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;">● ${escapeMobileHtml(m.st.label)}</span>
                        </div>
                    </div>

                    <div style="padding:20px 26px 18px;background:#f8fafc;box-sizing:border-box;">
                        <div style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:16px;padding:18px 22px;box-shadow:0 4px 14px rgba(15,23,42,0.05);">
                            <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;text-align:center;padding-bottom:16px;border-bottom:1.5px dashed #cbd5e1;">
                                <div style="padding:10px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                                    <div style="font-size:12px;color:#64748b;font-weight:600;">Offer Price</div>
                                    <div style="font-size:17px;color:#0f172a;font-weight:800;margin-top:4px;white-space:nowrap;">${escapeMobileHtml(m.offerStr)}</div>
                                </div>
                                <div style="padding:10px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                                    <div style="font-size:12px;color:#64748b;font-weight:600;">Lot Size</div>
                                    <div style="font-size:17px;color:#0f172a;font-weight:800;margin-top:4px;white-space:nowrap;">${m.lotRaw ? m.lotRaw : 'TBA'}</div>
                                </div>
                                <div style="padding:10px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                                    <div style="font-size:12px;color:#64748b;font-weight:600;">Subscription</div>
                                    <div style="font-size:17px;color:${m.subVal > 0 ? '#2563eb' : '#0f172a'};font-weight:800;margin-top:4px;white-space:nowrap;">${escapeMobileHtml(m.subStr)}</div>
                                </div>
                                <div style="padding:10px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                                    <div style="font-size:12px;color:#64748b;font-weight:600;">Issue Size</div>
                                    <div style="font-size:17px;color:#0f172a;font-weight:800;margin-top:4px;white-space:nowrap;">${escapeMobileHtml(m.issueCr)}</div>
                                </div>
                            </div>

                            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;padding:16px 4px;border-bottom:1.5px solid #e2e8f0;">
                                <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;">
                                    <span style="color:#64748b;font-weight:600;">Allotment Date:</span>
                                    <span style="color:#0f172a;font-weight:800;">${escapeMobileHtml(m.allotDate)}</span>
                                </div>
                                <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;">
                                    <span style="color:#64748b;font-weight:600;">Listing Date:</span>
                                    <span style="color:#0f172a;font-weight:800;">${escapeMobileHtml(m.listDate)}</span>
                                </div>
                                <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;">
                                    <span style="color:#64748b;font-weight:600;">${m.isListedBucket ? 'Profit (IND):' : 'Exp. Profit (IND):'}</span>
                                    <span style="color:${toneColor};font-weight:800;">${escapeMobileHtml(m.indProfitText)}</span>
                                </div>
                                <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;">
                                    <span style="color:#64748b;font-weight:600;">${m.isListedBucket ? 'Profit (sHNI):' : 'Exp. Profit (sHNI):'}</span>
                                    <span style="color:${toneColor};font-weight:800;">${escapeMobileHtml(m.hniProfitText)}</span>
                                </div>
                            </div>

                            ${m.isListedBucket ? `
                            <div style="display:grid;grid-template-columns:${m.currentPlainText ? '1fr 1px 1fr' : '1fr'};gap:0 18px;align-items:start;padding-top:14px;">
                                <div>
                                    <div style="font-size:12px;color:#64748b;font-weight:700;margin-bottom:4px;">Listing Price</div>
                                    <div style="font-size:15px;color:#0f172a;font-weight:800;line-height:1.45;">${escapeMobileHtml(m.listingPlainText).replace(/ \| /g, '<br/>')}</div>
                                </div>
                                ${m.currentPlainText ? `
                                <div style="background:#cbd5e1;height:100%;"></div>
                                <div>
                                    <div style="font-size:12px;color:#64748b;font-weight:700;margin-bottom:4px;">Current Price</div>
                                    <div style="font-size:15px;color:#0f172a;font-weight:800;line-height:1.45;">${escapeMobileHtml(m.currentPlainText).replace(/ \| /g, '<br/>')}</div>
                                </div>` : ''}
                            </div>` : `
                            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:14px;">
                                <div>
                                    <div style="font-size:12px;color:#64748b;font-weight:600;">Unlisted Price (Est.)</div>
                                    <div style="font-size:19px;color:${toneColor};font-weight:800;margin-top:2px;">${escapeMobileHtml(m.plainUnlisted)}</div>
                                </div>
                                <div style="font-size:12.5px;font-weight:700;color:#0369a1;background:#e0f2fe;border:1px solid #bae6fd;padding:7px 14px;border-radius:10px;white-space:nowrap;">
                                    IPO Dates: ${escapeMobileHtml(m.dateRange)}
                                </div>
                            </div>`}
                        </div>
                    </div>

                    <div style="background:linear-gradient(90deg,#f8fafc 0%,#f1f5f9 100%);border-top:1.5px solid #e2e8f0;padding:12px 24px;display:flex;justify-content:space-between;align-items:center;gap:14px;box-sizing:border-box;">
                        <div style="display:flex;align-items:center;gap:12px;text-align:left;min-width:0;">
                            <div style="flex:0 0 auto;background:#ffffff;padding:3px 7px;border-radius:7px;border:1px solid #cbd5e1;box-shadow:0 2px 6px rgba(15,23,42,0.08);display:inline-flex;align-items:center;justify-content:center;">
                                <img src="${escapeMobileHtml(brandLogoSrc)}" alt="LiveIPO" style="height:28px;width:auto;display:block;object-fit:contain;" />
                            </div>
                            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;">
                                <span style="font-size:13.5px;font-weight:800;color:#0f172a;white-space:nowrap;">Live IPO Portal</span>
                                <span style="font-size:11.5px;color:#475569;font-weight:600;">• Live IPO Tracking, Unlisted Price, Subscription &amp; Allotment</span>
                            </div>
                        </div>
                        <div style="flex:0 0 auto;font-size:11.5px;font-weight:800;color:#ffffff;background:linear-gradient(135deg,#0284c7 0%,#0369a1 100%);padding:6px 14px;border-radius:20px;box-shadow:0 2px 6px rgba(2,132,199,0.25);white-space:nowrap;">
                            🌐 www.liveipo.in
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(posterHost);
            const cardEl = posterHost.querySelector('#mobileCardPosterRoot');
            const imgs = Array.from(posterHost.querySelectorAll('img'));
            await Promise.all(imgs.map(async (img) => {
                if (!img.complete) {
                    await new Promise((res) => {
                        img.onload = res;
                        img.onerror = res;
                        setTimeout(res, 1500);
                    });
                }
                if (typeof img.decode === 'function') await img.decode().catch(() => {});
            }));
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

            const canvas = await window.html2canvas(cardEl, {
                scale: 3,
                width: posterWidth,
                height: cardEl.scrollHeight,
                windowWidth: posterWidth + 80,
                backgroundColor: '#ffffff',
                useCORS: true,
                allowTaint: false,
                imageTimeout: 4000,
                logging: false,
                onclone: utils.applyLightPosterOnClone
            });

            const safeName = m.cleanTitle.replace(/[^a-zA-Z0-9]/g, '_');
            const fileName = `${safeName}_IPO_Card.png`;
            if (typeof utils.deliverCapturedPosterCanvas === 'function') {
                await utils.deliverCapturedPosterCanvas(canvas, fileName, m.cleanTitle, shareText);
            }
        } catch (err) {
            console.error('Error generating mobile IPO card poster:', err);
            showMobileToast('Failed to generate HD card image. Please retry.');
        } finally {
            if (posterHost) posterHost.remove();
            if (btnEl) {
                btnEl.innerHTML = origBtnHtml;
                btnEl.disabled = false;
            }
        }
    }

    window.LiveIpoMobileShare = shareMobileIpo;
    window.LiveIpoToggleWatchlist = toggleWatchlistIpo;

    function ensureParsedIpoCache(masterMap) {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (state.parsedCacheMapRef === masterMap && state.parsedCacheDayKey === dayKey && state.parsedList.length > 0) {
            return state.parsedList;
        }
        const todayMs = now.getTime();
        const parseMs = (s) => {
            if (!s) return NaN;
            const t = new Date(s + 'T00:00:00').getTime();
            return Number.isNaN(t) ? NaN : t;
        };
        state.parsedList = Object.values(masterMap).filter(Boolean).map(ipo => {
            const id = String(ipo.id || '');
            const oMs = parseMs(ipo.openDate);
            const cMs = parseMs(ipo.closeDate);
            const lMs = parseMs(ipo.listingDate);
            let bucket = 'allotment';
            if (!Number.isNaN(oMs) && todayMs < oMs) bucket = 'upcoming';
            else if (!Number.isNaN(oMs) && !Number.isNaN(cMs) && todayMs >= oMs && todayMs <= cMs) bucket = 'live';
            else if (!Number.isNaN(lMs) && lMs === todayMs) bucket = 'listing';
            else if (!Number.isNaN(lMs) && todayMs > lMs) bucket = 'closed';

            const name = String(ipo.name || '');
            const subVal = computeSubscriptionVal(ipo);
            const gmpNum = Number(String(ipo.gmp || '').replace(/[^\d.-]/g, ''));
            const lotRaw = Number(ipo.lotRaw) || Number(String(ipo.lotSize || '').replace(/[^\d]/g, '')) || 0;
            const profitScore = (Number.isNaN(gmpNum) ? -99999 : gmpNum) * (lotRaw || 1);
            const sortDateMs = parseMs(ipo.openDate || ipo.closeDate) || 0;

            return {
                ipo,
                idLower: id.toLowerCase(),
                nameLower: name.toLowerCase(),
                isSme: String(ipo.type || '').toLowerCase().includes('sme'),
                bucket,
                isAllotOut: ipo.isAllotmentOut === true ? 1 : 0,
                subVal,
                profitScore,
                sortDateMs
            };
        });
        state.parsedCacheMapRef = masterMap;
        state.parsedCacheDayKey = dayKey;
        return state.parsedList;
    }

    window.renderMobileHomeFeed = function (dbData) {
        state.masterMap = dbData || state.masterMap;
        const cardsList = document.getElementById('mCardsList');
        const tabsBar = document.getElementById('mTabsBar');
        if (!cardsList || !tabsBar || !state.masterMap) return;

        const parsedAll = ensureParsedIpoCache(state.masterMap);
        const watchlist = new Set(getWatchlistIds());

        // Bucket counts matching Mainboard/SME + Search filters (cached parse = <1ms!)
        const baseFiltered = parsedAll.filter(entry => {
            if (entry.isSme && !state.showSme) return false;
            if (!entry.isSme && !state.showMainboard) return false;
            if (state.search) {
                if (!entry.nameLower.includes(state.search) && !entry.idLower.includes(state.search)) return false;
            }
            return true;
        });

        const counts = {
            live: 0,
            upcoming: 0,
            allotment: 0,
            listing: 0,
            closed: 0
        };
        for (let i = 0; i < baseFiltered.length; i++) {
            const b = baseFiltered[i].bucket;
            if (counts[b] !== undefined) counts[b]++;
        }

        if (!TAB_ORDER.includes(state.activeTab)) {
            state.activeTab = 'live';
        }

        const tabs = [
            { id: 'live', label: 'Live', count: counts.live },
            { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
            { id: 'allotment', label: 'Allotment', count: counts.allotment },
            { id: 'listing', label: 'Listing Today', count: counts.listing },
            { id: 'closed', label: 'Closed', count: counts.closed }
        ];

        tabsBar.innerHTML = tabs.map(t => `
            <button type="button" class="m-tab-btn ${state.activeTab === t.id ? 'active' : ''}" data-mtab="${t.id}">
                <span>${t.label}</span>
                <span class="m-tab-count">${t.count}</span>
            </button>
        `).join('');

        tabsBar.querySelectorAll('.m-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetTab = btn.getAttribute('data-mtab') || 'live';
                switchMobileTab(targetTab);
            });
        });

        const finalEntries = baseFiltered.filter(entry => entry.bucket === state.activeTab);

        const sortMode = SORT_MODES[state.sortIdx];
        finalEntries.sort((a, b) => {
            if (sortMode === 'latest' && state.activeTab === 'allotment') {
                if (a.isAllotOut !== b.isAllotOut) return b.isAllotOut - a.isAllotOut;
            }
            if (sortMode === 'sub') return b.subVal - a.subVal;
            if (sortMode === 'profit') return b.profitScore - a.profitScore;
            return b.sortDateMs - a.sortDateMs;
        });

        const triggerSlideAnim = () => {
            const dir = state.lastSlideDir;
            state.lastSlideDir = 0;
            cardsList.classList.remove('m-slide-from-right', 'm-slide-from-left');
            if (!dir) return;
            void cardsList.offsetWidth;
            cardsList.classList.add(dir > 0 ? 'm-slide-from-right' : 'm-slide-from-left');
        };

        const renderSlice = finalEntries.slice(0, 60).map(e => e.ipo);
        if (renderSlice.length === 0) {
            const tabLabel = TAB_LABELS[state.activeTab] || state.activeTab;
            cardsList.innerHTML = `
                <div style="text-align:center;padding:34px 16px;color:#94a3b8;font-size:13px;">
                    No ${escapeMobileHtml(tabLabel)} IPOs right now matching your filter.
                    ${state.activeTab === 'live' ? '<div style="margin-top:10px;"><button type="button" onclick="window.LiveIpoSwitchMobileTab(\'upcoming\', 1)" style="background:#6c63ff;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;">View Upcoming IPOs</button></div>' : ''}
                </div>
            `;
            triggerSlideAnim();
            return;
        }

        cardsList.innerHTML = renderSlice.map(ipo => {
            const id = String(ipo.id || '');
            const cleanTitle = String(ipo.name || id).replace(/\s+Details$/i, '').trim();
            const isSme = String(ipo.type || '').toLowerCase().includes('sme');
            const exchText = isSme ? (ipo.listingAt || 'NSE SME') : (ipo.listingAt ? ipo.listingAt.replace(/,\s*/g, ' • ') : 'Mainboard');
            const bucket = classifyIpoBucket(ipo);
            const isAllotToday = isAllotmentTodayPendingMobile(ipo);
            let st = { cls: 'listed', label: 'Listed' };
            if (bucket === 'live') st = { cls: 'live', label: 'Live' };
            else if (bucket === 'upcoming') st = { cls: 'upcoming', label: 'Upcoming' };
            else if (bucket === 'listing') st = { cls: 'listing', label: 'Listing Today' };
            else if (bucket === 'allotment') {
                if (ipo.isAllotmentOut === true) {
                    st = { cls: 'allotment', label: 'Allotment Out' };
                } else if (isAllotToday) {
                    st = { cls: 'allot-today', label: 'Allotment Today' };
                } else {
                    st = { cls: 'waiting', label: 'Waiting' };
                }
            }

            const cutOff = Number(ipo.cutOff) || Number(String(ipo.priceBand || '').split(/to|-/i).pop()?.replace(/[^\d.]/g, '')) || 0;
            const lotRaw = Number(ipo.lotRaw) || Number(String(ipo.lotSize || '').replace(/[^\d]/g, '')) || 0;
            const gmpNum = Number(String(ipo.gmp || '').replace(/[^\d.-]/g, ''));
            const hasGmp = ipo.gmp !== '' && ipo.gmp !== null && ipo.gmp !== undefined && !Number.isNaN(gmpNum);

            const customLots = Array.isArray(ipo.customLots) ? ipo.customLots : [];
            const retLots = customLots.find(l => /retail/i.test(l.app))?.lot || 1;
            const shniLots = customLots.find(l => /small\s*hni/i.test(l.app))?.lot || (isSme ? 3 : 14);

            const isListedBucket = (bucket === 'listing' || bucket === 'closed');
            let indProfitHtml = `<span class="m-val-muted">—</span>`;
            let hniProfitHtml = `<span class="m-val-muted">—</span>`;
            let unlistedHtml = `<span class="m-val-muted">${cutOff > 0 ? '₹' + cutOff + ' (0.0%)' : 'Awaiting'}</span>`;
            let plainUnlisted = cutOff > 0 ? `₹${cutOff}` : 'TBA';
            let listingData = null;
            let cachedQ = null;

            if (isListedBucket) {
                cachedQ = state.liveQuoteCache[id] || null;
                const ovNse = (cachedQ && cachedQ.nseQ && !(Number(ipo.listingPriceNse) > 0) && cachedQ.nseQ.opn > 0) ? cachedQ.nseQ.opn : 0;
                const ovBse = (cachedQ && cachedQ.bseQ && !(Number(ipo.listingPriceBse) > 0) && cachedQ.bseQ.opn > 0) ? cachedQ.bseQ.opn : 0;
                listingData = computeListingCardData(ipo, cutOff, lotRaw, retLots, shniLots, ovNse, ovBse);
                const toneCls = listingData.profitTone === 'green' ? 'm-val-green' : (listingData.profitTone === 'red' ? 'm-val-red' : 'm-val-muted');
                indProfitHtml = `<span class="${toneCls}">${escapeMobileHtml(listingData.indProfitText)}</span>`;
                hniProfitHtml = `<span class="${toneCls}">${escapeMobileHtml(listingData.hniProfitText)}</span>`;
            } else if (hasGmp && cutOff > 0 && lotRaw > 0) {
                const estP = cutOff + gmpNum;
                const pct = ((gmpNum / cutOff) * 100).toFixed(1);
                const sign = gmpNum >= 0 ? '+' : '';
                const cls = gmpNum >= 0 ? 'm-val-green' : 'm-val-red';
                const indP = Math.round(gmpNum * lotRaw * retLots);
                const hniP = Math.round(gmpNum * lotRaw * shniLots);
                plainUnlisted = `₹${estP.toLocaleString('en-IN')} (${sign}${pct}%)`;
                unlistedHtml = `<span class="${cls}">${escapeMobileHtml(plainUnlisted)}</span>`;
                indProfitHtml = `<span class="${cls}">${escapeMobileHtml(fmtProfitSigned(indP))}</span>`;
                hniProfitHtml = `<span class="${cls}">${escapeMobileHtml(fmtProfitSigned(hniP))}</span>`;
            }

            const subVal = computeSubscriptionVal(ipo);
            const subStr = subVal > 0 ? `${subVal.toFixed(2)}x` : '0.00x';
            const offerStr = ipo.priceBand ? `₹${String(ipo.priceBand).replace(/₹/g, '').replace(/\s+to\s+/i, '–')}` : (cutOff ? `₹${cutOff}` : 'TBA');
            const isSaved = watchlist.has(id);

            const logoRaw = resolveCleanIpoLogoUrl(ipo.logo);
            const fallbackCode = escapeMobileHtml(id.slice(0, 4) || cleanTitle.slice(0, 3).toUpperCase());
            const logoInner = (logoRaw.startsWith('http') || logoRaw.startsWith('data:image/'))
                ? `<img loading="lazy" decoding="async" src="${escapeMobileHtml(logoRaw)}" alt="${escapeMobileHtml(cleanTitle)}" onerror="this.parentElement.innerHTML='<span>${fallbackCode}</span>'" />`
                : `<span>${fallbackCode}</span>`;

            let ctaHtml = `<a class="m-btn-cta primary" href="${buildPageHref(`ipo-detail.html?id=${encodeURIComponent(id)}`)}">Details</a>`;
            if (bucket === 'allotment') {
                ctaHtml = `<a class="m-btn-cta success" href="${buildPageHref(`allotment-checker.html?ipoId=${encodeURIComponent(id)}`)}">Check</a>`;
            } else if (bucket === 'live') {
                ctaHtml = `<a class="m-btn-cta primary" href="${buildPageHref(`ipo-bid.html?id=${encodeURIComponent(id)}`)}">Apply</a>`;
            } else if (bucket === 'upcoming') {
                ctaHtml = `<button type="button" class="m-btn-cta notify" onclick="window.LiveIpoToggleWatchlist('${escapeMobileHtml(id)}', event)">${isSaved ? 'Saved ✓' : 'Notify'}</button>`;
            }

            const detailHref = buildPageHref(`ipo-detail.html?id=${encodeURIComponent(id)}`);

            const actionsHtml = `
                <div class="m-card-actions">
                    <a class="m-btn-view" href="${detailHref}">View</a>
                    ${ctaHtml}
                    <button type="button" class="m-btn-icon ${isSaved ? 'saved' : ''}" onclick="window.LiveIpoToggleWatchlist('${escapeMobileHtml(id)}', event)" title="Bookmark">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                    </button>
                    <button type="button" class="m-btn-icon" onclick="window.LiveIpoMobileShare('${escapeMobileHtml(id)}', event, this)" title="Share">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                    </button>
                </div>
            `;

            const priceAndFooterHtml = isListedBucket ? `
                    <div class="m-div-dashed"></div>
                    <div class="m-dual-price-box">
                        <div class="m-dual-col">
                            <div class="m-exch-lbl">Listing Price</div>
                            <div class="m-list-price-slot">${listingData.rowsHtml}</div>
                        </div>
                        <div class="m-dual-divider"></div>
                        <div class="m-dual-col">
                            <div class="m-exch-lbl">Current Price</div>
                            <div class="m-curr-price-slot" data-ipo-id="${escapeMobileHtml(id)}">${buildCurrentPriceBoxHtml(cachedQ)}</div>
                        </div>
                    </div>
                    <div class="m-div-solid"></div>
                    <div class="m-card-footer m-footer-listed" onclick="event.stopPropagation()">
                        <div class="m-overall-ret-slot">${buildOverallReturnPillHtml(cachedQ, cutOff)}</div>
                        ${actionsHtml}
                    </div>
            ` : `
                    <div class="m-div-solid"></div>
                    <div class="m-card-footer" onclick="event.stopPropagation()">
                        <div>
                            <div class="m-unlisted-lbl">Unlisted Price (Est.)</div>
                            <div class="m-unlisted-val">${unlistedHtml}</div>
                        </div>
                        ${actionsHtml}
                    </div>
            `;

            return `
                <article class="mobile-ipo-card"${isListedBucket ? ` data-live-id="${escapeMobileHtml(id)}"` : ''} onclick="window.location.href='${detailHref}'">
                    <div class="m-card-head">
                        <div class="m-logo-box">${logoInner}</div>
                        <div class="m-title-wrap">
                            <div class="m-ipo-title">${escapeMobileHtml(cleanTitle)}</div>
                            <div class="m-ipo-dates">${escapeMobileHtml(formatShortRange(ipo.openDate, ipo.closeDate))}</div>
                        </div>
                        <div class="m-badge-stack">
                            <span class="m-pill ${isSme ? 'm-pill-sme' : 'm-pill-mainboard'}">${escapeMobileHtml(exchText)}</span>
                            <span class="m-pill m-pill-${st.cls}"><span class="m-dot"></span>${st.label}</span>
                        </div>
                    </div>

                    <div class="m-div-solid"></div>

                    <div class="m-metrics-grid">
                        <div>
                            <div class="m-metric-lbl">Offer Price</div>
                            <div class="m-metric-val">${escapeMobileHtml(offerStr)}</div>
                        </div>
                        <div>
                            <div class="m-metric-lbl">Lot Size</div>
                            <div class="m-metric-val">${lotRaw ? lotRaw : 'TBA'}</div>
                        </div>
                        <div>
                            <div class="m-metric-lbl">Subscription</div>
                            <div class="m-metric-val ${subVal > 0 ? 'accent' : ''}">${subStr}</div>
                        </div>
                        <div>
                            <div class="m-metric-lbl">Issue Size</div>
                            <div class="m-metric-val">${escapeMobileHtml(compactIssueCr(ipo.totalSize))}</div>
                        </div>
                    </div>

                    <div class="m-div-dashed"></div>

                    <div class="m-kv-list">
                        <div class="m-kv-row"><span class="m-kv-k">Allotment Date:</span><span class="m-kv-v">${escapeMobileHtml(formatCardDate(ipo.allotmentDate))}${isAllotToday ? ' <span class="allot-today-mini inline">Today</span>' : ''}</span></div>
                        <div class="m-kv-row"><span class="m-kv-k">Listing Date:</span><span class="m-kv-v">${escapeMobileHtml(formatCardDate(ipo.listingDate))}</span></div>
                        <div class="m-kv-row"><span class="m-kv-k">${isListedBucket ? 'Profit (IND):' : 'Exp. Profit (IND):'}</span><span class="m-kv-v${isListedBucket ? ' m-ind-profit-slot' : ''}">${indProfitHtml}</span></div>
                        <div class="m-kv-row"><span class="m-kv-k">${isListedBucket ? 'Profit (sHNI):' : 'Exp. Profit (sHNI):'}</span><span class="m-kv-v${isListedBucket ? ' m-hni-profit-slot' : ''}">${hniProfitHtml}</span></div>
                    </div>

                    ${priceAndFooterHtml}
                </article>
            `;
        }).join('');
        triggerSlideAnim();
        setupMobileCurrentPriceLoader(cardsList);
    };

    function renderDrawerUserCard() {
        const card = document.getElementById('mDrawerUserCard');
        if (!card) return;
        let user = null;
        try { user = JSON.parse(localStorage.getItem('live_ipo_user') || 'null'); } catch (_) {}
        if (user && user.email) {
            card.innerHTML = `
                <div style="min-width:0;">
                    <div style="font-size:12.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeMobileHtml(user.name || 'Investor')}</div>
                    <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeMobileHtml(user.email)}</div>
                </div>
                <button type="button" onclick="window.handleUserLogout && handleUserLogout()" style="background:#ef4444;color:#fff;border:none;border-radius:7px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;">Logout</button>
            `;
        } else {
            card.innerHTML = `
                <div style="font-size:12px;color:#cbd5e1;font-weight:600;">Sync Demat &amp; Watchlist</div>
                <button type="button" id="mDrawerSignInBtn" style="background:#6c63ff;color:#fff;border:none;border-radius:7px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">Sign In</button>
            `;
            document.getElementById('mDrawerSignInBtn')?.addEventListener('click', () => {
                toggleMobileDrawer(false);
                if (typeof window.openAuthModal === 'function') window.openAuthModal('login', true);
            });
        }
    }

    function bootstrapMobileAppUi() {
        if (!isUserPortalPage()) return;
        applyThemeAndMobileClasses();
        injectMobileShellDom();
        renderDrawerUserCard();
        initCapacitorNativeHooks();

        if (window.__LIVEIPO_MASTER_IPOS__) {
            window.renderMobileHomeFeed(window.__LIVEIPO_MASTER_IPOS__);
        } else if (isHomeIndexPage()) {
            // Instant 0ms render from local cache while fresh cloud data loads in background
            try {
                const cachedMaster = JSON.parse(localStorage.getItem(MASTER_CACHE_KEY) || 'null');
                if (cachedMaster && typeof cachedMaster === 'object' && Object.keys(cachedMaster).length > 0) {
                    const publishedOnly = {};
                    Object.entries(cachedMaster).forEach(([k, v]) => {
                        if (v && v.isPublished !== false) publishedOnly[k] = v;
                    });
                    if (Object.keys(publishedOnly).length > 0) {
                        window.renderMobileHomeFeed(publishedOnly);
                    }
                }
            } catch (_) {}
        }
        window.addEventListener('live_ipo_master_loaded', (e) => {
            if (e && e.detail) window.renderMobileHomeFeed(e.detail);
        });
        window.addEventListener('live_ipo_auth_changed', renderDrawerUserCard);
        window.addEventListener('resize', applyThemeAndMobileClasses);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrapMobileAppUi);
    } else {
        bootstrapMobileAppUi();
    }
})();
