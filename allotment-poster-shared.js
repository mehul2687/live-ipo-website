(function (root) {
    'use strict';

    function esc(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatReadableDate(dateStr) {
        if (!dateStr || dateStr === 'N/A' || dateStr === '-') return '-';
        const clean = String(dateStr).trim();
        let d = null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
            const [y, m, day] = clean.split('-').map(Number);
            d = new Date(Date.UTC(y, m - 1, day));
        } else {
            d = new Date(clean);
        }
        if (!d || isNaN(d.getTime())) return clean;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const dd = String(d.getUTCDate()).padStart(2, '0');
        return `${dd} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }

    function resolveIssuePrice(ipo) {
        let price = parseFloat(ipo?.cutOff) || 0;
        if (price <= 0 && ipo?.priceBand) {
            const nums = String(ipo.priceBand).replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
            if (nums && nums.length > 0) {
                price = parseFloat(nums[nums.length - 1]) || 0;
            }
        }
        return price;
    }

    function extractAllotmentPosterMetrics(ipo) {
        const ipoObj = ipo || {};
        const name = String(ipoObj.name || 'IPO Details').trim();
        const shortCompany = name.replace(/\s*IPO\s*Details$/i, '').replace(/\s*IPO$/i, '').trim() || name;
        const isSme = /sme/i.test(String(ipoObj.type || '')) || /sme/i.test(String(ipoObj.listingAt || ''));
        const typeLabel = `${ipoObj.type || (isSme ? 'SME' : 'Mainboard')} IPO`;

        const cutOff = resolveIssuePrice(ipoObj);
        const priceBandStr = (ipoObj.priceBand && ipoObj.priceBand !== '₹-') ? `₹${ipoObj.priceBand}` : (cutOff > 0 ? `₹${cutOff}` : 'N/A');
        const lotRaw = parseInt(ipoObj.lotRaw, 10) || parseInt(ipoObj.lotSize, 10) || 0;
        const lotText = lotRaw > 0 ? `${lotRaw} Shares` : (ipoObj.lotSize || '-');
        const minInvNum = (cutOff > 0 && lotRaw > 0) ? Math.round(cutOff * lotRaw) : 0;
        const minInvText = minInvNum > 0 ? `₹${minInvNum.toLocaleString('en-IN')}` : '-';

        // Total & Category Subscription
        const subShares = Array.isArray(ipoObj.subShares) ? ipoObj.subShares : [];
        let totOff = 0, totApp = 0;
        const getTimes = (cat) => {
            const r = subShares.find(x => x && x.cat === cat);
            const off = Number(r?.off) || 0;
            const app = Number(r?.app) || 0;
            if (off <= 0) return null;
            return app > 0 ? `${(app / off).toFixed(2)}x` : '0.00x';
        };
        subShares.forEach(r => {
            if (!r) return;
            if (r.cat !== 'B-NII(₹10L+)' && r.cat !== 'S-NII(₹2-10L)') {
                totOff += Number(r.off) || 0;
                totApp += Number(r.app) || 0;
            }
        });
        const totalTimes = totOff > 0 ? `${(totApp / totOff).toFixed(2)}x` : '-';
        const qibTimes = getTimes('QIB');
        const niiTimes = getTimes('NII');
        const retailTimes = getTimes('Retail');

        const subParts = [];
        if (retailTimes) subParts.push(`Retail: ${retailTimes}`);
        if (qibTimes) subParts.push(`QIB: ${qibTimes}`);
        else if (niiTimes) subParts.push(`NII: ${niiTimes}`);
        const subBreakdownText = subParts.join(' • ') || 'Category data synced';

        // Unlisted Price vs Issue Size fallback
        const gmpNum = parseFloat(String(ipoObj.gmp || '').replace(/₹|,/g, '').trim());
        const hasValidGmp = !isNaN(gmpNum) && gmpNum !== 0 && cutOff > 0;
        let unlistedText = '';
        let unlistedSubText = '';
        let unlistedPositive = true;
        if (hasValidGmp) {
            const unlistedPrice = Math.round((cutOff + gmpNum) * 100) / 100;
            const pct = Math.round(((gmpNum / cutOff) * 100) * 10) / 10;
            const pctStr = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
            const sign = pct > 0 ? '+' : '';
            unlistedPositive = gmpNum >= 0;
            unlistedText = `₹${unlistedPrice.toLocaleString('en-IN')} (${sign}${pctStr})`;
            const profitPerLot = lotRaw > 0 ? Math.round(gmpNum * lotRaw) : 0;
            unlistedSubText = profitPerLot !== 0
                ? `${profitPerLot > 0 ? 'Est. Profit' : 'Est. Loss'}: ₹${Math.abs(profitPerLot).toLocaleString('en-IN')} / lot`
                : `Premium: ${gmpNum > 0 ? '+' : '-'}₹${Math.abs(gmpNum)}`;
        }

        const totalSizeRaw = String(ipoObj.totalSize || '').trim();
        const crMatch = totalSizeRaw.match(/₹\s*[\d,.]+\s*Cr/i);
        const sharesMatch = totalSizeRaw.match(/[\d,]+\s*shares?/i);
        const shortIssueSize = crMatch ? crMatch[0].replace(/\s+/g, ' ') : (totalSizeRaw && totalSizeRaw !== 'N/A' ? totalSizeRaw : '');

        const allotmentDateText = formatReadableDate(ipoObj.allotmentDate);
        const listingDateText = formatReadableDate(ipoObj.listingDate);
        const regName = String(ipoObj.regName || 'Official Registrar Portal').trim();
        const regWeb = String(ipoObj.regWeb || '').trim();
        const listingAt = String(ipoObj.listingAt || 'BSE, NSE').trim();
        const id = String(ipoObj.id || '').trim();

        const headerMetaParts = [];
        if (priceBandStr !== 'N/A') headerMetaParts.push(`Price: ${priceBandStr}`);
        if (lotRaw > 0) headerMetaParts.push(`Lot: ${lotText}`);
        if (shortIssueSize) headerMetaParts.push(`Issue Size: ${shortIssueSize}`);

        const initials = shortCompany.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'IPO';

        return {
            id,
            name,
            shortCompany,
            isSme,
            typeLabel,
            cutOff,
            priceBandStr,
            lotRaw,
            lotText,
            minInvText,
            totalTimes,
            qibTimes,
            niiTimes,
            retailTimes,
            subBreakdownText,
            hasValidGmp,
            unlistedText,
            unlistedSubText,
            unlistedPositive,
            totalSizeRaw,
            shortIssueSize,
            shortSharesText: sharesMatch ? sharesMatch[0] : (totalSizeRaw || 'Mainboard / SME Issue'),
            allotmentDateText,
            listingDateText,
            regName,
            regWeb,
            listingAt,
            headerMetaLine: headerMetaParts.join('  •  '),
            initials
        };
    }

    function buildAllotmentPosterCardHtml(ipo, options = {}) {
        const m = extractAllotmentPosterMetrics(ipo);
        const companyLogoUri = options.companyLogoUri || '';
        const brandLogoUri = options.brandLogoUri || '';
        const checkerDomain = options.checkerPath || 'liveipo.in/allotment-checker.html';

        const svgCheckCircle = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
        const svgMegaphone = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#15803d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
        const svgBolt = '<svg width="12" height="12" viewBox="0 0 24 24" fill="#d97706" stroke="#d97706" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
        const svgSearch = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
        const svgArrowUpRight = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>';
        const svgLock = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
        const svgGreenTick = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline points="20 6 9 17 4 12"/></svg>';

        const headerLogoHtml = companyLogoUri
            ? `<img src="${esc(companyLogoUri)}" alt="${esc(m.name)}" style="max-height:42px; max-width:98px; width:auto; height:auto; object-fit:contain; display:block;">`
            : `<span style="font-size:14px; font-weight:800; color:#0f172a; letter-spacing:0.4px; white-space:nowrap;">${esc(m.initials)}</span>`;

        const brandLogoHtml = brandLogoUri
            ? `<div style="background:#ffffff; padding:3px 7px; border-radius:7px; border:1px solid #cbd5e1; box-shadow:0 2px 6px rgba(15,23,42,0.08); display:inline-flex; align-items:center; flex-shrink:0;">
                   <img src="${esc(brandLogoUri)}" alt="LiveIPO" style="height:28px; width:auto; display:block; object-fit:contain;">
               </div>`
            : '';

        const middleThirdCard = m.hasValidGmp
            ? `<div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px;">
                   <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">UNLISTED PRICE</div>
                   <div style="font-size:13.5px; color:${m.unlistedPositive ? '#16a34a' : '#dc2626'}; font-weight:800; margin-top:3px;">${esc(m.unlistedText)}</div>
                   <div style="font-size:10.5px; color:${m.unlistedPositive ? '#15803d' : '#b91c1c'}; font-weight:700; margin-top:2px;">${esc(m.unlistedSubText)}</div>
               </div>`
            : `<div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px;">
                   <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">TOTAL ISSUE SIZE</div>
                   <div style="font-size:13.5px; color:#0f172a; font-weight:800; margin-top:3px;">${esc(m.shortIssueSize || 'IPO Issue')}</div>
                   <div style="font-size:10.5px; color:#475569; font-weight:600; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(m.shortSharesText)}</div>
               </div>`;

        const sampleLot = m.lotRaw > 0 ? m.lotRaw : 100;

        return `
<div id="allotmentPosterCard" style="width:960px; background:#ffffff; border:1.5px solid #cbd5e1; border-radius:16px; overflow:hidden; box-sizing:border-box; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; text-align:left;">
  <!-- 1. Top Header Bar -->
  <div style="background:linear-gradient(135deg,#09152b 0%,#172a4f 55%,#0f172a 100%); color:#ffffff; padding:15px 22px; display:flex; align-items:center; justify-content:space-between; gap:16px; border-bottom:3.5px solid #22c55e; box-sizing:border-box;">
    <div style="flex:0 0 auto; min-width:56px; max-width:116px; height:50px; background:#ffffff; padding:4px 8px; border-radius:10px; box-shadow:0 4px 12px rgba(0,0,0,0.3); display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box;">
      ${headerLogoHtml}
    </div>
    <div style="flex:1 1 auto; text-align:center; min-width:0; padding:0 4px;">
      <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:19px; font-weight:800; color:#ffffff; letter-spacing:-0.25px; line-height:1.25;">${esc(m.name)}</span>
        <span style="background:${m.isSme ? 'linear-gradient(135deg,#9333ea 0%,#7e22ce 100%)' : 'linear-gradient(135deg,#0284c7 0%,#0ea5e9 100%)'}; color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800;">${esc(m.typeLabel)}</span>
      </div>
      ${m.headerMetaLine ? `<div style="font-size:12px; color:#cbd5e1; margin-top:5px; font-weight:600;">${esc(m.headerMetaLine)}</div>` : ''}
    </div>
    <div style="flex:0 0 auto; background:linear-gradient(135deg,#16a34a 0%,#15803d 100%); border:1.5px solid #86efac; color:#ffffff; padding:7px 14px; border-radius:22px; font-size:12px; font-weight:800; letter-spacing:0.2px; white-space:nowrap; box-shadow:0 3px 10px rgba(22,163,74,0.45); display:inline-flex; align-items:center; gap:6px;">
      ${svgCheckCircle}<span>ALLOTMENT OUT</span>
    </div>
  </div>

  <!-- 2. Main Split Section -->
  <div style="background-color:#f8fafc; background-image:radial-gradient(#cbd5e1 0.8px, transparent 0.8px); background-size:16px 16px; padding:18px 22px; display:flex; gap:20px; align-items:stretch; box-sizing:border-box;">
    <!-- Left: Mini Auto PAN Checker Phone Preview -->
    <div style="flex:0 0 315px; background:#0f172a; border-radius:24px; padding:10px; box-shadow:0 14px 28px rgba(15,23,42,0.22); border:2px solid #334155; display:flex; flex-direction:column; box-sizing:border-box;">
      <div style="background:#ffffff; border-radius:16px; overflow:hidden; flex:1; display:flex; flex-direction:column;">
        <div style="background:linear-gradient(135deg,#1e3a8a,#2563eb); color:#ffffff; padding:10px 12px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:11.5px; font-weight:800; display:inline-flex; align-items:center; gap:5px;">${svgBolt}<span style="color:#ffffff;">LiveIPO Auto PAN Checker</span></span>
          <span style="font-size:10px; background:rgba(255,255,255,0.22); padding:2px 6px; border-radius:10px; font-weight:700;">AUTO</span>
        </div>
        <div style="padding:10px 11px 8px; border-bottom:1px solid #e2e8f0; background:#f8fafc;">
          <div style="font-size:11px; font-weight:700; color:#0f172a; margin-bottom:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${esc(m.shortCompany)}
          </div>
          <div style="display:flex; gap:5px; font-size:9.5px; font-weight:700;">
            <span style="background:#e2e8f0; color:#334155; padding:2px 6px; border-radius:6px;">Checked: Auto</span>
            <span style="background:#dcfce7; color:#15803d; padding:2px 6px; border-radius:6px;">Allotted</span>
            <span style="background:#fee2e2; color:#b91c1c; padding:2px 6px; border-radius:6px;">Not Allotted</span>
          </div>
        </div>
        <div style="padding:9px 10px; display:flex; flex-direction:column; gap:7px; flex:1;">
          <div style="background:#dcfce7; border:1px solid #86efac; border-radius:9px; padding:8px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:800; color:#0f172a;">ACCOUNT 1</span>
              <span style="font-size:9.5px; font-weight:700; color:#475569;">AB***1234K</span>
            </div>
            <div style="font-size:10.5px; font-weight:800; color:#15803d; margin-top:3px;">Allotted: ${esc(sampleLot)} shares (Applied: ${esc(sampleLot)})</div>
          </div>
          <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:9px; padding:8px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:800; color:#0f172a;">ACCOUNT 2</span>
              <span style="font-size:9.5px; font-weight:700; color:#475569;">CD***5678M</span>
            </div>
            <div style="font-size:10.5px; font-weight:700; color:#b91c1c; margin-top:3px;">Not Allotted (Applied: ${esc(sampleLot)} shares)</div>
          </div>
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:8px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11px; font-weight:800; color:#334155;">ACCOUNT 3</span>
              <span style="font-size:9.5px; font-weight:700; color:#64748b;">EF***9012P</span>
            </div>
            <div style="font-size:10.5px; font-weight:600; color:#64748b; margin-top:3px;">No Record Found (Not Applied)</div>
          </div>
        </div>
        <div style="background:#eff6ff; border-top:1px solid #dbeafe; padding:7px 10px; text-align:center; font-size:10px; font-weight:800; color:#1d4ed8;">
          Check All Saved Demat PANs in 1 Click!
        </div>
      </div>
    </div>

    <!-- Right: Announcement + IPO Bifurcation + 3 Steps -->
    <div style="flex:1 1 auto; display:flex; flex-direction:column; justify-content:space-between; gap:12px; min-width:0;">
      <div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:14px; padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:12px; box-shadow:0 3px 10px rgba(15,23,42,0.05);">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:46px; height:46px; border-radius:12px; background:linear-gradient(135deg,#dcfce7,#bbf7d0); display:flex; align-items:center; justify-content:center; flex-shrink:0;">
            ${svgMegaphone}
          </div>
          <div>
            <div style="font-size:22px; font-weight:900; color:#0f172a; line-height:1.1; letter-spacing:-0.4px;">
              Allotment Status is <span style="color:#16a34a;">OUT!</span>
            </div>
            <div style="display:inline-flex; align-items:center; gap:5px; margin-top:5px; background:linear-gradient(90deg,#fef08a,#fde047); color:#0f172a; padding:3px 10px; border-radius:6px; font-size:12px; font-weight:800;">
              ${svgBolt}<span>Check Your Allotment in Seconds!</span>
            </div>
          </div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div style="font-size:10.5px; color:#64748b; font-weight:700;">ALLOTMENT DATE</div>
          <div style="font-size:14px; font-weight:800; color:#0f172a; margin-top:2px;">${esc(m.allotmentDateText)}</div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:9px;">
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px;">
          <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">ISSUE PRICE &amp; LOT</div>
          <div style="font-size:13.5px; color:#0f172a; font-weight:800; margin-top:3px;">${esc(m.cutOff > 0 ? `₹${m.cutOff} / share` : m.priceBandStr)}</div>
          <div style="font-size:10.5px; color:#475569; font-weight:600; margin-top:2px;">${esc(m.lotText)} (${esc(m.minInvText)})</div>
        </div>
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px;">
          <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">TOTAL SUBSCRIBED</div>
          <div style="font-size:13.5px; color:#1d4ed8; font-weight:800; margin-top:3px;">${esc(m.totalTimes)} Overall</div>
          <div style="font-size:10.5px; color:#475569; font-weight:600; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(m.subBreakdownText)}</div>
        </div>
        ${middleThirdCard}
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px; grid-column:span 2;">
          <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">OFFICIAL REGISTRAR</div>
          <div style="font-size:13px; color:#0f172a; font-weight:800; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(m.regName)}</div>
          <div style="font-size:10.5px; color:#0284c7; font-weight:600; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(m.regWeb ? `${m.regWeb} • Live PAN Lookup Ready` : 'Official Allotment Portal Linked')}</div>
        </div>
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:9px 11px;">
          <div style="font-size:10px; color:#64748b; font-weight:700; letter-spacing:0.25px;">LISTING DATE</div>
          <div style="font-size:13.5px; color:#0f172a; font-weight:800; margin-top:3px;">${esc(m.listingDateText)}</div>
          <div style="font-size:10.5px; color:#475569; font-weight:600; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Exchanges: ${esc(m.listingAt)}</div>
        </div>
      </div>

      <div style="background:#ffffff; border:1.5px solid #bae6fd; border-radius:12px; padding:11px 14px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <div style="flex:1; display:flex; align-items:center; gap:8px;">
            <span style="width:26px; height:26px; border-radius:50%; background:#0284c7; color:#ffffff; font-size:12px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">1</span>
            <div style="font-size:11px; line-height:1.25;"><strong style="color:#0f172a; display:block;">Open Link</strong><span style="color:#64748b; font-weight:600;">liveipo.in Portal</span></div>
          </div>
          <span style="color:#94a3b8; font-weight:800;">→</span>
          <div style="flex:1; display:flex; align-items:center; gap:8px;">
            <span style="width:26px; height:26px; border-radius:50%; background:#ea580c; color:#ffffff; font-size:12px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">2</span>
            <div style="font-size:11px; line-height:1.25;"><strong style="color:#0f172a; display:block;">Select IPO</strong><span style="color:#64748b; font-weight:600;">Auto-loads PANs</span></div>
          </div>
          <span style="color:#94a3b8; font-weight:800;">→</span>
          <div style="flex:1; display:flex; align-items:center; gap:8px;">
            <span style="width:26px; height:26px; border-radius:50%; background:#16a34a; color:#ffffff; font-size:12px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">3</span>
            <div style="font-size:11px; line-height:1.25;"><strong style="color:#0f172a; display:block;">Instant Result</strong><span style="color:#64748b; font-weight:600;">No Re-Typing</span></div>
          </div>
        </div>
        <div style="margin-top:9px; padding-top:8px; border-top:1px dashed #cbd5e1; display:flex; align-items:center; justify-content:space-between; font-size:11px; font-weight:700; color:#334155;">
          <span style="display:inline-flex; align-items:center; gap:4px;">${svgGreenTick}<span>No Repeated PAN Typing</span></span>
          <span style="display:inline-flex; align-items:center; gap:4px;">${svgBolt}<span>Direct Registrar Sync</span></span>
          <span style="display:inline-flex; align-items:center; gap:4px;">${svgLock}<span>Safe &amp; 100% Free</span></span>
        </div>
      </div>
    </div>
  </div>

  <!-- 3. Branded Footer with Dedicated Link -->
  <div style="background:linear-gradient(90deg,#f8fafc 0%,#f1f5f9 100%); border-top:1.5px solid #e2e8f0; padding:10px 22px; display:flex; justify-content:space-between; align-items:center; gap:14px; box-sizing:border-box;">
    <div style="display:flex; align-items:center; gap:12px; min-width:0;">
      ${brandLogoHtml}
      <div style="font-size:12px; min-width:0;">
        <span style="font-size:13px; font-weight:800; color:#0f172a;">Live IPO Portal</span>
        <span style="color:#475569; font-weight:600;"> • Dedicated Allotment Link: <strong style="color:#0369a1;">${esc(checkerDomain)}</strong></span>
      </div>
    </div>
    <div style="flex:0 0 auto; font-size:12px; font-weight:800; color:#ffffff; background:linear-gradient(135deg,#16a34a 0%,#15803d 100%); padding:7px 16px; border-radius:20px; box-shadow:0 2px 8px rgba(22,163,74,0.3); white-space:nowrap; display:inline-flex; align-items:center; gap:6px;">
      ${svgSearch}<span>Check Allotment Now</span>${svgArrowUpRight}
    </div>
  </div>
</div>`.trim();
    }

    const exportedApi = {
        extractAllotmentPosterMetrics,
        buildAllotmentPosterCardHtml
    };
    if (root) {
        root.LiveIpoAllotmentPoster = exportedApi;
    }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
