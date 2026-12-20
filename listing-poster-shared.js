(function (root) {
    'use strict';

    function esc(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function fmtMoney(n, decimals = 2) {
        const num = Number(n) || 0;
        return '₹' + num.toLocaleString('en-IN', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
    }

    function fmtIntMoney(n) {
        return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
    }

    function fmtDate(dStr) {
        if (!dStr || dStr === 'N/A' || dStr === '-') return '-';
        const clean = String(dStr).trim();
        let d = null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
            const [y, m, day] = clean.split('-').map(Number);
            d = new Date(Date.UTC(y, m - 1, day));
        } else {
            d = new Date(clean);
        }
        if (!d || isNaN(d.getTime())) return clean;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${String(d.getUTCDate()).padStart(2, '0')} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }

    function resolveOfferPrice(ipo) {
        let price = parseFloat(ipo?.cutOff) || 0;
        if (price <= 0 && ipo?.priceBand) {
            const nums = String(ipo.priceBand).replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
            if (nums && nums.length > 0) {
                price = parseFloat(nums[nums.length - 1]) || 0;
            }
        }
        return price;
    }

    function extractListingPosterMetrics(ipo) {
        const obj = ipo || {};
        const name = String(obj.name || 'IPO Details').trim();
        const shortName = name.replace(/\s*IPO\s*Details$/i, ' IPO').trim();
        const isSme = /sme/i.test(String(obj.type || '')) || /sme/i.test(String(obj.listingAt || ''));
        const typeLabel = `${obj.type || (isSme ? 'SME' : 'Mainboard')} IPO`;

        const cutOff = resolveOfferPrice(obj);
        const lotRaw = parseInt(obj.lotRaw, 10) || parseInt(obj.lotSize, 10) || 1;
        const nse = Number(obj.listingPriceNse) || 0;
        const bse = Number(obj.listingPriceBse) || 0;
        const primaryEx = nse > 0 ? 'NSE OPEN' : 'BSE OPEN';
        const listPrice = nse > 0 ? nse : bse;

        const diffPerShare = (cutOff > 0 && listPrice > 0) ? (listPrice - cutOff) : 0;
        const pct = (cutOff > 0 && listPrice > 0) ? (diffPerShare / cutOff) * 100 : 0;
        const isProfit = diffPerShare >= 0;
        const isFlat = Math.abs(diffPerShare) < 0.005;

        const rawLots = Array.isArray(obj.customLots) && obj.customLots.length > 0
            ? obj.customLots
            : [{ app: 'Retail Min', lot: 1 }, { app: 'Small HNI', lot: 14 }, { app: 'Big HNI', lot: 68 }];

        const tiers = rawLots.slice(0, 3).map(row => {
            const lots = parseInt(row?.lot, 10) || 1;
            const appName = String(row?.app || '');
            const shares = lots * lotRaw;
            const inv = shares * cutOff;
            const pl = Math.abs(diffPerShare * shares);
            const title = /small|s-hni|s-nii/i.test(appName)
                ? 'SMALL HNI (sHNI)'
                : (/big|b-hni|b-nii/i.test(appName) ? 'BIG HNI (bHNI)' : 'RETAIL (MIN)');
            return { title, lots, shares, inv, pl };
        });

        const exchangeCompare = [];
        if (nse > 0 && cutOff > 0) {
            const np = ((nse - cutOff) / cutOff) * 100;
            exchangeCompare.push({ ex: 'NSE', price: nse, pct: np });
        }
        if (bse > 0 && cutOff > 0) {
            const bp = ((bse - cutOff) / cutOff) * 100;
            exchangeCompare.push({ ex: 'BSE', price: bse, pct: bp });
        }

        const initials = shortName
            .replace(/\b(IPO|Limited|Ltd\.?)\b/gi, ' ')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(w => w[0])
            .join('')
            .toUpperCase() || 'IPO';

        return {
            id: String(obj.id || '').trim(),
            name,
            shortName,
            isSme,
            typeLabel,
            cutOff,
            lotRaw,
            nse,
            bse,
            primaryEx,
            listPrice,
            hasListingPrice: listPrice > 0 && cutOff > 0,
            diffPerShare,
            pct,
            isProfit,
            isFlat,
            tiers,
            exchangeCompare,
            listingDateText: fmtDate(obj.listingDate),
            initials
        };
    }

    function buildListingPosterCardHtml(ipo, options = {}) {
        const m = extractListingPosterMetrics(ipo);
        const companyLogoUri = options.companyLogoUri || '';
        const brandLogoUri = options.brandLogoUri || '';

        const theme = m.isProfit ? {
            accent: '#16a34a',
            accentBorder: '#86efac',
            accentHeaderGrad: 'linear-gradient(135deg,#062c1e 0%,#0f3d2e 55%,#091c18 100%)',
            pillBg: 'linear-gradient(135deg,#16a34a 0%,#15803d 100%)',
            heroBg: 'linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%)',
            heroBorder: '#86efac',
            badgeBg: '#dcfce7',
            badgeText: '#15803d',
            cardTint: '#f0fdf4',
            cardBorder: '#bbf7d0',
            valColor: '#15803d',
            dotTint: '#bbf7d0',
            label: m.isFlat ? 'FLAT LISTING' : 'LISTING GAIN',
            plLabel: m.isFlat ? 'Flat Return' : 'Listing Profit',
            sign: m.isFlat ? '' : '+',
            arrowSvg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
            chartSvg: '<svg width="72" height="54" viewBox="0 0 72 54" fill="none"><rect x="6" y="34" width="10" height="16" rx="2" fill="#86efac"/><rect x="21" y="26" width="10" height="24" rx="2" fill="#4ade80"/><rect x="36" y="18" width="10" height="32" rx="2" fill="#22c55e"/><rect x="51" y="8" width="10" height="42" rx="2" fill="#16a34a"/><path d="M8 28 L34 15 L58 4" stroke="#15803d" stroke-width="3" stroke-linecap="round"/><polyline points="50,3 59,4 58,13" stroke="#15803d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        } : {
            accent: '#dc2626',
            accentBorder: '#fca5a5',
            accentHeaderGrad: 'linear-gradient(135deg,#2b0910 0%,#45121b 55%,#1f0a0e 100%)',
            pillBg: 'linear-gradient(135deg,#dc2626 0%,#b91c1c 100%)',
            heroBg: 'linear-gradient(135deg,#fef2f2 0%,#fee2e2 100%)',
            heroBorder: '#fca5a5',
            badgeBg: '#fee2e2',
            badgeText: '#b91c1c',
            cardTint: '#fef2f2',
            cardBorder: '#fecaca',
            valColor: '#b91c1c',
            dotTint: '#fecaca',
            label: 'LISTING LOSS',
            plLabel: 'Listing Loss',
            sign: '-',
            arrowSvg: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></svg>',
            chartSvg: '<svg width="72" height="54" viewBox="0 0 72 54" fill="none"><rect x="6" y="10" width="10" height="40" rx="2" fill="#fca5a5"/><rect x="21" y="18" width="10" height="32" rx="2" fill="#f87171"/><rect x="36" y="26" width="10" height="24" rx="2" fill="#ef4444"/><rect x="51" y="34" width="10" height="16" rx="2" fill="#dc2626"/><path d="M8 6 L34 20 L58 32" stroke="#b91c1c" stroke-width="3" stroke-linecap="round"/><polyline points="50,33 59,32 58,23" stroke="#b91c1c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        };

        const exchangeCompareHtml = m.exchangeCompare.map(item =>
            `${item.ex}: <strong>${esc(fmtMoney(item.price))}</strong> (${item.pct >= 0 ? '+' : ''}${item.pct.toFixed(2)}%)`
        ).join(' &nbsp;•&nbsp; ');

        const tierCardsHtml = m.tiers.map(t => `
          <div style="background:#ffffff; border:1.5px solid ${theme.cardBorder}; border-radius:13px; overflow:hidden; box-shadow:0 3px 10px rgba(15,23,42,0.04);">
            <div style="background:${theme.heroBg}; padding:8px 13px; border-bottom:1px solid ${theme.cardBorder}; display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:800; color:#0f172a; letter-spacing:0.3px;">${esc(t.title)}</span>
              <span style="font-size:10.5px; font-weight:700; color:#475569;">${t.lots} Lot${t.lots > 1 ? 's' : ''} (${t.shares.toLocaleString('en-IN')} sh)</span>
            </div>
            <div style="padding:11px 13px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px;">
                <span style="font-size:11px; color:#64748b; font-weight:700;">Investment</span>
                <span style="font-size:13.5px; color:#0f172a; font-weight:800;">${esc(fmtIntMoney(t.inv))}</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding-top:7px; border-top:1px dashed #e2e8f0;">
                <span style="font-size:11px; color:#64748b; font-weight:700;">${esc(theme.plLabel)}</span>
                <span style="font-size:16px; color:${theme.valColor}; font-weight:900;">${esc(theme.sign + fmtIntMoney(t.pl))}</span>
              </div>
            </div>
          </div>`).join('');

        const headerLogoHtml = companyLogoUri
            ? `<img src="${esc(companyLogoUri)}" alt="${esc(m.name)}" style="max-height:42px; max-width:98px; width:auto; height:auto; object-fit:contain; display:block;">`
            : `<span style="font-size:15px; font-weight:800; color:#0f172a;">${esc(m.initials)}</span>`;

        const brandLogoHtml = brandLogoUri
            ? `<div style="background:#ffffff; padding:3px 7px; border-radius:7px; border:1px solid #cbd5e1; box-shadow:0 2px 6px rgba(15,23,42,0.08); display:inline-flex; align-items:center; flex-shrink:0;">
                   <img src="${esc(brandLogoUri)}" alt="LiveIPO" style="height:28px; width:auto; display:block; object-fit:contain;">
               </div>`
            : '';

        return `
<div id="listingPosterCard" style="width:920px; background:#ffffff; border:1.5px solid ${theme.cardBorder}; border-radius:16px; overflow:hidden; box-sizing:border-box; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; text-align:left;">
  <div style="background:${theme.accentHeaderGrad}; color:#ffffff; padding:15px 22px; display:flex; align-items:center; justify-content:space-between; gap:16px; border-bottom:3.5px solid ${theme.accent}; box-sizing:border-box;">
    <div style="flex:0 0 auto; min-width:56px; max-width:116px; height:50px; background:#ffffff; padding:4px 8px; border-radius:10px; box-shadow:0 4px 12px rgba(0,0,0,0.3); display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box;">
      ${headerLogoHtml}
    </div>
    <div style="flex:1 1 auto; text-align:center; min-width:0;">
      <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:19px; font-weight:800; color:#ffffff; letter-spacing:-0.25px;">${esc(m.name)}</span>
        <span style="background:${m.isSme ? 'linear-gradient(135deg,#9333ea 0%,#7e22ce 100%)' : 'linear-gradient(135deg,#0284c7 0%,#0ea5e9 100%)'}; color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800;">${esc(m.typeLabel)}</span>
      </div>
      <div style="font-size:12px; color:#cbd5e1; margin-top:5px; font-weight:600;">
        Listing Date: ${esc(m.listingDateText)}  •  Lot Size: ${m.lotRaw} Shares  •  Issue Price: ₹${m.cutOff}
      </div>
    </div>
    <div style="flex:0 0 auto; background:${theme.pillBg}; border:1.5px solid ${theme.accentBorder}; color:#ffffff; padding:7px 14px; border-radius:22px; font-size:12px; font-weight:800; white-space:nowrap; display:inline-flex; align-items:center; gap:6px; box-shadow:0 3px 10px rgba(0,0,0,0.28);">
      ${theme.arrowSvg}<span>LISTING UPDATE</span>
    </div>
  </div>

  <div style="background-color:${theme.cardTint}; background-image:radial-gradient(${theme.dotTint} 0.9px, transparent 0.9px); background-size:16px 16px; padding:18px 22px 15px; box-sizing:border-box;">
    <div style="display:flex; gap:14px; align-items:stretch; margin-bottom:14px;">
      <div style="flex:1.45; background:#ffffff; border:2px solid ${theme.heroBorder}; border-radius:14px; padding:15px 18px; display:flex; align-items:center; justify-content:space-between; box-shadow:0 4px 14px rgba(15,23,42,0.05);">
        <div>
          <div style="font-size:11px; font-weight:800; color:#64748b; letter-spacing:0.4px;">LISTED AT (${esc(m.primaryEx)})</div>
          <div style="display:flex; align-items:baseline; gap:12px; margin-top:4px; flex-wrap:wrap;">
            <span style="font-size:36px; font-weight:900; color:#0f172a; letter-spacing:-0.8px; line-height:1;">${esc(fmtMoney(m.listPrice))}</span>
            <span style="background:${theme.badgeBg}; color:${theme.badgeText}; padding:5px 11px; border-radius:20px; font-size:13px; font-weight:800; display:inline-flex; align-items:center; gap:5px; border:1px solid ${theme.heroBorder};">
              ${theme.arrowSvg}<span>${esc(theme.sign + Math.abs(m.pct).toFixed(2))}% ${esc(theme.label)}</span>
            </span>
          </div>
          <div style="font-size:11.5px; color:#475569; font-weight:600; margin-top:8px;">
            ${exchangeCompareHtml}
          </div>
        </div>
        <div style="flex-shrink:0; opacity:0.95;">${theme.chartSvg}</div>
      </div>

      <div style="flex:0.8; background:#ffffff; border:1.5px solid ${theme.cardBorder}; border-radius:14px; padding:15px 18px; display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="font-size:11px; font-weight:800; color:#64748b; letter-spacing:0.4px;">OFFER (ISSUE) PRICE</div>
          <div style="font-size:28px; font-weight:900; color:#0f172a; margin-top:4px; line-height:1.05;">${esc(fmtMoney(m.cutOff, Number.isInteger(m.cutOff) ? 0 : 2))}</div>
        </div>
        <div style="margin-top:8px; padding-top:8px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:11px; color:#64748b; font-weight:700;">Per Share ${m.isFlat ? 'Change' : (m.isProfit ? 'Gain' : 'Loss')}</span>
          <span style="font-size:14px; font-weight:800; color:${theme.valColor};">${esc(theme.sign + fmtMoney(Math.abs(m.diffPerShare)))}</span>
        </div>
      </div>
    </div>

    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px;">
      ${tierCardsHtml}
    </div>

    <div style="margin-top:11px; text-align:center; font-size:11px; font-weight:600; color:#475569;">
      *Returns are indicative and calculated based on listing price at open on ${esc(m.primaryEx.replace(' OPEN', ''))}.
    </div>
  </div>

  <div style="background:linear-gradient(90deg,#f8fafc 0%,#f1f5f9 100%); border-top:1.5px solid #e2e8f0; padding:10px 22px; display:flex; justify-content:space-between; align-items:center; gap:14px; box-sizing:border-box;">
    <div style="display:flex; align-items:center; gap:12px;">
      ${brandLogoHtml}
      <div style="font-size:12px;">
        <span style="font-size:13px; font-weight:800; color:#0f172a;">Live IPO Portal</span>
        <span style="color:#475569; font-weight:600;"> • Real-Time IPO Listing Gain, Unlisted Price &amp; Returns Tracker</span>
      </div>
    </div>
    <div style="font-size:11.5px; font-weight:800; color:#ffffff; background:${theme.pillBg}; padding:6px 15px; border-radius:20px; box-shadow:0 2px 6px rgba(0,0,0,0.2); white-space:nowrap;">
      www.liveipo.in
    </div>
  </div>
</div>`.trim();
    }

    const exportedApi = {
        extractListingPosterMetrics,
        buildListingPosterCardHtml
    };
    if (root) {
        root.LiveIpoListingPoster = exportedApi;
    }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
