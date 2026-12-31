let currentEditingId = null;
let isManualId = false;
let adminCurrentPage = 1;
let adminPageSize = 50; // બાય ડિફોલ્ટ ૫૦ IPO
let adminSearchQuery = '';
// ==========================================
// ADMIN PANEL SCRIPT (JSONBin.io Cloud Synced)
// ==========================================

const ADMIN_BIN_ID = "6aaf80f9ac6210605ae1bce6";
const ADMIN_API_KEY = "$2a$10$Pl5b/ekYZXhRBmQVY6DwieMC10GztytHM9d7CnR0zqmje7BWYj6yC";
const ADMIN_SESSION_STORAGE_KEY = 'live_ipo_admin_session_v1';
let currentAdminUser = null;

function getStoredAdminSession() {
    try {
        const raw = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
        if (!raw) return null;
        const s = JSON.parse(raw);
        if (!s || !s.token) return null;
        if (s.expiresAt && Date.now() >= Number(s.expiresAt)) {
            sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
            return null;
        }
        return s;
    } catch (_) {
        return null;
    }
}

function getStoredAdminToken() {
    return getStoredAdminSession()?.token || '';
}

function saveAdminSession(token, expiresAt, user) {
    sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify({
        token,
        expiresAt: expiresAt || (Date.now() + 12 * 60 * 60 * 1000),
        user: user || currentAdminUser || {}
    }));
    if (user) currentAdminUser = user;
}

function clearAdminSessionAndRedirect(showExpiredMsg = false) {
    try {
        sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
        localStorage.removeItem('live_ipo_admin_logged');
    } catch (_) {}
    if (showExpiredMsg) {
        alert('🔒 તમારું Admin Session સમાપ્ત થઈ ગયું છે. કૃપા કરીને ફરીથી Login કરો.');
    }
    window.location.replace('login.html');
}

function getAdminAuthHeaders(extra = {}) {
    const headers = { ...extra };
    const token = getStoredAdminToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    } else {
        const pin = (typeof getStoredAdminPin === 'function' ? getStoredAdminPin() : '') || '';
        if (pin) headers['x-admin-key'] = pin;
    }
    return headers;
}

async function verifyAdminSessionOnServer() {
    const sess = getStoredAdminSession();
    if (!sess || !sess.token) {
        clearAdminSessionAndRedirect(false);
        return false;
    }
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-auth/verify?_t=${Date.now()}`, {
            headers: { 'Authorization': `Bearer ${sess.token}` },
            cache: 'no-store'
        }, 7000);
        if (res.status === 401 || res.status === 403) {
            clearAdminSessionAndRedirect(false);
            return false;
        }
        if (res.ok) {
            const data = await res.json();
            if (data && data.ok && data.user) {
                currentAdminUser = data.user;
                saveAdminSession(sess.token, sess.expiresAt, data.user);
                document.documentElement.classList.remove('admin-auth-pending');
                return true;
            }
        }
    } catch (_) {
        // Temporary network hiccup — allow UI reveal only if unexpired session token exists; writes still strictly checked by Worker
        currentAdminUser = sess.user || null;
        document.documentElement.classList.remove('admin-auth-pending');
        return true;
    }
    clearAdminSessionAndRedirect(false);
    return false;
}

document.addEventListener('DOMContentLoaded', async () => {
    const verified = await verifyAdminSessionOnServer();
    if (!verified) return;

    // ૦. સૌથી પહેલા Cloudflare Cloud Worker અને/અથવા Local Token સ્ટેટસ ચકાસી બટન અપડેટ કરો
    updateSyncTokenButtonUi();
    checkSyncWorkerHealth(true).then(wh => {
        updateSyncTokenButtonUi();
        if (!wh.hasToken) {
            const storedGhToken = getStoredGithubToken();
            if (storedGhToken) {
                validateGithubToken(storedGhToken).then(res => {
                    if (!res.valid && res.reason !== 'network') {
                        updateSyncTokenButtonUi(false);
                    }
                }).catch(() => {});
            }
        }
    }).catch(() => {});

    // ૧. પેજ લોડ થતાં જ ક્લાઉડ અને લોકલમાંથી ડેશબોર્ડ ડેટા લોડ કરો
    await loadAdminDashboard();
    loadRegistrarDropdown();
    updateLotCalculations();

    // ૨. IPO ના નામ પરથી ઓટોમેટિક શોર્ટ કોડ (Unique ID) બનાવવા માટે
    const nameInput = document.getElementById('adm_name');
    const idInput = document.getElementById('adm_id');

    window.generateUniqueCodeFromName = function(name) {
        if (!name) return '';
        const words = name.replace(/ipo/gi, '').trim().split(/\s+/).filter(Boolean);
        let initials = '';
        for (let i = 0; i < Math.min(words.length, 3); i++) {
            if (words[i].length > 0) {
                initials += words[i][0].toUpperCase();
            }
        }
        if (!initials) initials = 'IPO';
        const randomNum = Math.floor(100 + Math.random() * 900);
        return initials + randomNum;
    };

    window.autoGenerateIpoCode = function() {
        const nInput = document.getElementById('adm_name');
        const iInput = document.getElementById('adm_id');
        if (iInput) {
            const nameVal = nInput ? nInput.value.trim() : '';
            iInput.value = window.generateUniqueCodeFromName(nameVal || 'IPO');
            isManualId = false;
        }
    };

    if (nameInput && idInput) {
        nameInput.addEventListener('input', function() {
            // જો યુઝરે જાતે કોડ એડિટ કર્યો હોય, તો નામ બદલવાથી તેને ઓવરરાઈટ ન કરવું
            if (isManualId) return;

            const val = nameInput.value.trim();
            if (val.length > 0) {
                idInput.value = window.generateUniqueCodeFromName(val);
            } else {
                idInput.value = '';
            }
        });

        // જો યુઝર જાતે કોડમાં કોઈ ટાઇપિંગ કે એડિટ કરે તો તે માન્ય રહેશે
        idInput.addEventListener('input', function() {
            if (idInput.value.trim().length > 0) {
                isManualId = true; // યુઝરે પોતાનો કસ્ટમ કોડ દાખલ કર્યો
            } else {
                isManualId = false; // જો સંપૂર્ણ ખાલી કરી નાખે, તો ફરી કંપની નામ પરથી આવી શકે
            }
        });
    }

    // ૩. IPO Type બદલાય ત્યારે એક્સચેન્જ ઓટોમેટિક સેટ કરવા માટે
    const typeSelect = document.getElementById('adm_type');
    const cbBse = document.getElementById('ex_bse');
    const cbNse = document.getElementById('ex_nse');

    if (typeSelect && cbBse && cbNse) {
        typeSelect.addEventListener('change', function() {
            if (this.value === 'Mainboard') {
                cbBse.checked = true;
                cbNse.checked = true;
            } else if (this.value === 'SME') {
                cbBse.checked = true;
                cbNse.checked = false;
            }
        });
    }

    // ૪. Price Band End માં વેલ્યુ નાખતા જ કટ-ઓફ પ્રાઇઝમાં ઓટોમેટિક આવી જાય
    const priceEndInput = document.getElementById('adm_priceEnd');
    const cutOffInput = document.getElementById('adm_cutOff');

    if (priceEndInput && cutOffInput) {
        priceEndInput.addEventListener('input', function() {
            cutOffInput.value = priceEndInput.value;
            updateLotCalculations();
        });
    }

    // ૪.૧ લોટ સાઈઝ અને ઇન્વેસ્ટમેન્ટ રકમની ઓટોમેટિક ગણતરી માટે લિસનર્સ
    ['adm_cutOff', 'adm_priceStart', 'adm_lotRaw', 'lot_retail', 'lot_shni', 'lot_bhni'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', updateLotCalculations);
        }
    });

    // ૪.૨ યુઝર જ્યારે મેન્યુઅલ ડેટા ટાઈપ કરે ત્યારે તે સેક્શનનું "Lock Manual" ચેકબોક્સ ઓટોમેટિક ઓન થઈ જાય
    const markManualLock = (selector, lockCheckboxId) => {
        document.querySelectorAll(selector).forEach(input => {
            const evt = input.tagName === 'SELECT' ? 'change' : 'input';
            input.addEventListener(evt, () => {
                const lockCb = document.getElementById(lockCheckboxId);
                if (lockCb && !lockCb.checked) {
                    lockCb.checked = true;
                }
            });
        });
    };

    markManualLock('#adm_name, #adm_type, #adm_logo, #adm_about', 'lock_manual_basic');
    markManualLock('input[id^="fin_"]', 'lock_manual_fin');
    markManualLock('input[id^="val_"]', 'lock_manual_val');
    markManualLock('#lot_retail, #lot_shni, #lot_bhni, #app_name_retail, #app_name_shni, #app_name_bhni', 'lock_manual_lots');
    markManualLock('input[id^="sub_"], input[id^="app_"]', 'lock_manual_sub');
    markManualLock('#adm_openDate, #adm_closeDate, #adm_allotmentDate, #adm_listingDate', 'lock_manual_dates');
    markManualLock('#adm_priceStart, #adm_priceEnd, #adm_cutOff, #adm_lotRaw, #adm_faceValue, #adm_totalSize, #adm_freshissue, #adm_ofs', 'lock_manual_issue');
    markManualLock('#adm_bseCode, #adm_nseCode, #adm_isinCode, #adm_mcScId, #adm_listingPriceNse, #adm_listingPriceBse', 'lock_manual_listing');
    markManualLock('#adm_cc_name, #adm_cc_address, #adm_cc_phone, #adm_cc_email, #adm_cc_web', 'lock_manual_contact');

    // ૫. Form Save Helper & Submit Handler (ક્લાઉડ સેવ સાથે)
    window.saveCurrentFormToCloud = async function({ silent = false, closeDrawer = true, deferNewIpoPoster = false } = {}) {
            const ipoIdInput = document.getElementById('adm_id');
            if (!ipoIdInput) return null;
            const ipoId = ipoIdInput.value.trim().toUpperCase();
            if (!ipoId) {
                alert("કૃપા કરીને Unique IPO Code / ID દાખલ કરો.");
                return null;
            }

            let dbData = await fetchAdminDataFromCloud({ strictCloud: true });
            const isBrandNewIpo = !currentEditingId && !dbData[ipoId];

            // જો એડિટ કરતી વખતે યુઝરે આઈડી બદલ્યો હોય, તો જૂનો આઈડી ડીલીટ કરવો જેથી ડુપ્લિકેટ ન બને
            if (currentEditingId && currentEditingId !== ipoId) {
                if (dbData[currentEditingId]) {
                    delete dbData[currentEditingId];
                }
            }
            let existingIpo = dbData[ipoId] || (currentEditingId ? dbData[currentEditingId] || {} : {});

            const pStart = document.getElementById('adm_priceStart').value.trim();
            const pEnd = document.getElementById('adm_priceEnd').value.trim();
            const combinedPriceBand = (pStart && pEnd) ? `${pStart} to ${pEnd}` : (pStart || pEnd || '');

            let exchanges = [];
            const exBse = document.getElementById('ex_bse');
            const exNse = document.getElementById('ex_nse');
            if (exBse && exBse.checked) exchanges.push('BSE');
            if (exNse && exNse.checked) exchanges.push('NSE');
            const listingAtVal = exchanges.length > 0 ? exchanges.join(', ') : 'BSE, NSE';

            const listPriceNseRaw = document.getElementById('adm_listingPriceNse')?.value.trim() || '';
            const listPriceBseRaw = document.getElementById('adm_listingPriceBse')?.value.trim() || '';

            const savedRegUrl = document.getElementById('adm_allotmentLink').value.trim() || document.getElementById('adm_registrarSelect').value || '';
            const matchedReg = findRegistrarOptionMatch(savedRegUrl, existingIpo.regName || '', existingIpo.regWeb || '');
            const existingRegMatch = findRegistrarOptionMatch(existingIpo.registrarUrl || '', existingIpo.regName || '', existingIpo.regWeb || '');
            const isSameRegistrar = !existingRegMatch || !matchedReg || (existingRegMatch.id && matchedReg.id ? existingRegMatch.id === matchedReg.id : existingRegMatch.name === matchedReg.name);

            const matchedCanonicalId = matchedReg ? (matchedReg.id || detectCanonicalRegistrarId(`${matchedReg.name || ''} ${matchedReg.website || ''} ${matchedReg.url || ''}`)) : detectCanonicalRegistrarId(savedRegUrl);

            const ipoData = {
                id: ipoId,
                name: document.getElementById('adm_name').value,
                logo: document.getElementById('adm_logo').value || existingIpo.logo || ipoId,
                type: document.getElementById('adm_type').value,
                about: document.getElementById('adm_about').value,
                priceBand: combinedPriceBand,
                cutOff: parseFloat(document.getElementById('adm_cutOff').value) || 0,
                lotRaw: parseInt(document.getElementById('adm_lotRaw').value) || existingIpo.lotRaw || (document.getElementById('adm_type')?.value === 'SME' ? 1000 : 1),
                lotSize: (parseInt(document.getElementById('adm_lotRaw').value) || existingIpo.lotRaw || (document.getElementById('adm_type')?.value === 'SME' ? 1000 : 1)) + " Shares",
                faceValue: document.getElementById('adm_faceValue').value || "₹10 per share",
                empDiscount: document.getElementById('adm_empDiscount').value || "Nil",
                totalSize: document.getElementById('adm_totalSize').value || "N/A",
                freshIssue: document.getElementById('adm_freshissue').value || "N/A",
                ofs: document.getElementById('adm_ofs').value || "N/A",
                listingAt: listingAtVal,
                bseCode: document.getElementById('adm_bseCode')?.value.trim() || existingIpo.bseCode || '',
                nseCode: (document.getElementById('adm_nseCode')?.value.trim() || existingIpo.nseCode || '').toUpperCase(),
                isinCode: (document.getElementById('adm_isinCode')?.value.trim() || existingIpo.isinCode || '').toUpperCase(),
                mcScId: document.getElementById('adm_mcScId')?.value.trim() || existingIpo.mcScId || '',
                listingPriceNse: listPriceNseRaw ? (parseFloat(listPriceNseRaw) || existingIpo.listingPriceNse || null) : (existingIpo.listingPriceNse || null),
                listingPriceBse: listPriceBseRaw ? (parseFloat(listPriceBseRaw) || existingIpo.listingPriceBse || null) : (existingIpo.listingPriceBse || null),
                openDate: document.getElementById('adm_openDate').value,
                closeDate: document.getElementById('adm_closeDate').value,
                allotmentDate: document.getElementById('adm_allotmentDate').value,
                listingDate: document.getElementById('adm_listingDate').value,
                gmp: document.getElementById('adm_gmp').value,
                estPrice: document.getElementById('adm_estPrice').value,
                bookProfit: document.getElementById('adm_bookProfit').value,
                
                // Chittorgarh Key સેવ કરવા માટે
                chittorgarhKey: document.getElementById('adm_chittorgarhKey')?.value.trim() || '',
                
                isPublished: Boolean(document.getElementById('adm_isPublished')?.checked),
                isAllotmentOut: document.getElementById('adm_isAllotmentOut').checked,
                registrarUrl: savedRegUrl,
                registrarId: matchedCanonicalId || (isSameRegistrar ? (existingIpo.registrarId || '') : ''),
                regName: (matchedReg && matchedReg.name) || (isSameRegistrar ? (existingIpo.regName || '') : ''),
                regWeb: (matchedReg && matchedReg.website) || cleanRegistrarHost(savedRegUrl) || (isSameRegistrar ? (existingIpo.regWeb || '') : ''),
                regMobile: (isSameRegistrar && existingIpo.regMobile) || (matchedReg && matchedReg.mobile) || '',
                regEmail: (isSameRegistrar && existingIpo.regEmail) || (matchedReg && matchedReg.email) || '',
                companyContactName: document.getElementById('adm_cc_name')?.value.trim() || '',
                companyContactAddress: document.getElementById('adm_cc_address')?.value.trim() || '',
                companyContactPhone: document.getElementById('adm_cc_phone')?.value.trim() || '',
                companyContactEmail: document.getElementById('adm_cc_email')?.value.trim() || '',
                companyContactWebsite: document.getElementById('adm_cc_web')?.value.trim() || '',
                rhpLink: document.getElementById('adm_rhpLink')?.value.trim() || '',
                drhpLink: existingIpo.drhpLink || '',
                anchorLink: document.getElementById('adm_anchorLink')?.value.trim() || '',
                valuation: {
                    eps: document.getElementById('val_eps')?.value.trim() || existingIpo.valuation?.eps || '-',
                    pe: document.getElementById('val_pe')?.value.trim() || existingIpo.valuation?.pe || '-',
                    ronw: document.getElementById('val_ronw')?.value.trim() || existingIpo.valuation?.ronw || '-',
                    nav: document.getElementById('val_nav')?.value.trim() || existingIpo.valuation?.nav || '-',
                    ebitdaMargin: document.getElementById('val_ebitda')?.value.trim() || existingIpo.valuation?.ebitdaMargin || '-',
                    patMargin: document.getElementById('val_pat')?.value.trim() || existingIpo.valuation?.patMargin || '-'
                },
                
                // રિઝર્વેશન પર્સન્ટેજ ડેટા સેવ કરવા માટે
                reservation: (() => {
                    const qRaw = document.getElementById('res_qib')?.value.trim() || '';
                    const nRaw = document.getElementById('res_nii')?.value.trim() || '';
                    const rRaw = document.getElementById('res_retail')?.value.trim() || '';
                    const hasRes = Boolean(qRaw || nRaw || rRaw || (Array.isArray(existingIpo?.reservation) && existingIpo.reservation.length > 0));
                    const qPct = qRaw || (hasRes ? '0' : '50');
                    const nPct = nRaw || (hasRes ? '0' : '15');
                    const rPct = rRaw || (hasRes ? '0' : '35');
                    return [
                        { category: "QIB", percentage: qPct + "%", ...(parseFloat(qPct) > 0 && existingIpo?.reservation?.[0]?.shares ? { shares: existingIpo.reservation[0].shares } : {}) },
                        { category: "NII (HNI)", percentage: nPct + "%", ...(parseFloat(nPct) > 0 && existingIpo?.reservation?.[1]?.shares ? { shares: existingIpo.reservation[1].shares } : {}) },
                        { category: "Retail", percentage: rPct + "%", ...(parseFloat(rPct) > 0 && existingIpo?.reservation?.[2]?.shares ? { shares: existingIpo.reservation[2].shares } : {}) }
                    ];
                })(),
                
                // સબસ્ક્રિપ્શન શેર ડેટા સેવ કરવા માટે
                subShares: [
                    { cat: "QIB", off: parseInt(document.getElementById('sub_qib_off')?.value) || 0, app: parseInt(document.getElementById('sub_qib_app')?.value) || 0 },
                    { cat: "NII", off: parseInt(document.getElementById('sub_nii_off')?.value) || 0, app: parseInt(document.getElementById('sub_nii_app')?.value) || 0 },
                    { cat: "B-NII(₹10L+)", off: parseInt(document.getElementById('sub_bnii_off')?.value) || 0, app: parseInt(document.getElementById('sub_bnii_app')?.value) || 0 },
                    { cat: "S-NII(₹2-10L)", off: parseInt(document.getElementById('sub_snii_off')?.value) || 0, app: parseInt(document.getElementById('sub_snii_app')?.value) || 0 },
                    { cat: "Retail", off: parseInt(document.getElementById('sub_retail_off')?.value) || 0, app: parseInt(document.getElementById('sub_retail_app')?.value) || 0 },
                    { cat: "Employee", off: parseInt(document.getElementById('sub_emp_off')?.value) || 0, app: parseInt(document.getElementById('sub_emp_app')?.value) || 0 },
                    { cat: "Shareholder", off: parseInt(document.getElementById('sub_sh_off')?.value) || 0, app: parseInt(document.getElementById('sub_sh_app')?.value) || 0 }
                ],

                // એપ્લિકેશન બ્રેકઅપ ડેટા સેવ કરવા માટે
                subApps: [
                    { cat: "B-NII(₹10L+)", off: parseInt(document.getElementById('app_bnii_off')?.value) || 0, app: parseInt(document.getElementById('app_bnii_app')?.value) || 0 },
                    { cat: "S-NII(₹2-10L)", off: parseInt(document.getElementById('app_snii_off')?.value) || 0, app: parseInt(document.getElementById('app_snii_app')?.value) || 0 },
                    { cat: "Retail", off: parseInt(document.getElementById('app_retail_off')?.value) || 0, app: parseInt(document.getElementById('app_retail_app')?.value) || 0 }
                ],
                
                customLots: [
                    { app: document.getElementById('app_name_retail').value || "Retail Min", lot: parseInt(document.getElementById('lot_retail').value) || 1 },
                    { app: document.getElementById('app_name_shni').value || "Small HNI", lot: parseInt(document.getElementById('lot_shni').value) || 14 },
                    { app: document.getElementById('app_name_bhni').value || "Big HNI", lot: parseInt(document.getElementById('lot_bhni').value) || 68 }
                ],

                fin: {
                    fy24: { yr: document.getElementById('fin_24_yr')?.value || "FY-2024", ast: document.getElementById('fin_24_ast')?.value || '-', rev: document.getElementById('fin_24_rev')?.value || '-', exp: document.getElementById('fin_24_exp')?.value || '-', prf: document.getElementById('fin_24_prf')?.value || '-' },
                    fy25: { yr: document.getElementById('fin_25_yr')?.value || "FY-2025", ast: document.getElementById('fin_25_ast')?.value || '-', rev: document.getElementById('fin_25_rev')?.value || '-', exp: document.getElementById('fin_25_exp')?.value || '-', prf: document.getElementById('fin_25_prf')?.value || '-' },
                    fy26: { yr: document.getElementById('fin_26_yr')?.value || "FY-2026", ast: document.getElementById('fin_26_ast')?.value || '-', rev: document.getElementById('fin_26_rev')?.value || '-', exp: document.getElementById('fin_26_exp')?.value || '-', prf: document.getElementById('fin_26_prf')?.value || '-' },
                    jun26: { yr: document.getElementById('fin_jun_yr')?.value || "30 Jun 2026", ast: document.getElementById('fin_jun_ast')?.value || '-', rev: document.getElementById('fin_jun_rev')?.value || '-', exp: document.getElementById('fin_jun_exp')?.value || '-', prf: document.getElementById('fin_jun_prf')?.value || '-' }
                },

                // મેન્યુઅલ લોક સેટિંગ્સ - ઓટો સિંક ક્રાઉલરથી ઓવરરાઈટ રોકવા માટે
                manualBasicInfo: document.getElementById('lock_manual_basic')?.checked || false,
                manualDates: document.getElementById('lock_manual_dates')?.checked || false,
                manualIssueInfo: document.getElementById('lock_manual_issue')?.checked || false,
                manualLots: document.getElementById('lock_manual_lots')?.checked || false,
                manualFin: document.getElementById('lock_manual_fin')?.checked || false,
                manualValuation: document.getElementById('lock_manual_val')?.checked || false,
                manualSub: document.getElementById('lock_manual_sub')?.checked || false,
                manualListingInfo: document.getElementById('lock_manual_listing')?.checked || false,
                manualCompanyContact: document.getElementById('lock_manual_contact')?.checked || false,
                manualLockAll: document.getElementById('lock_manual_all')?.checked || false
            };

            const wasPublished = Boolean(existingIpo ? existingIpo.isPublished !== false : false);
            const isNowPublished = Boolean(ipoData.isPublished);
            const wasAllotmentOut = Boolean(existingIpo && existingIpo.isAllotmentOut);
            const wasAwaitingNewTg = Boolean(existingIpo && existingIpo.awaitingNewIpoTelegram);
            const alreadySentNewTg = Boolean(existingIpo && existingIpo.newIpoPosterSent);
            const shouldTriggerNewTgNow = Boolean(isNowPublished && (isBrandNewIpo || wasAwaitingNewTg) && !deferNewIpoPoster && !alreadySentNewTg);
            const shouldTriggerAllotTgNow = Boolean(isNowPublished && ipoData.isAllotmentOut && (!wasAllotmentOut || !wasPublished));

            ipoData.awaitingNewIpoTelegram = Boolean((isBrandNewIpo || wasAwaitingNewTg) && !alreadySentNewTg && (!isNowPublished || deferNewIpoPoster));
            ipoData.newIpoPosterSent = Boolean(alreadySentNewTg || shouldTriggerNewTgNow);

            const oldEditingId = (currentEditingId && currentEditingId !== ipoId) ? currentEditingId : '';
            dbData[ipoId] = ipoData;
            
            // ક્લાઉડ અને લોકલસ્ટોરેજ બંનેમાં સેવ કરો
            const saveRes = await saveAdminDataToCloud(dbData, {
                upsertMeta: {
                    action: 'upsert',
                    ipoId,
                    ipoData,
                    oldIpoId: oldEditingId,
                    deferNewIpoPoster: Boolean(deferNewIpoPoster || !isNowPublished)
                }
            });
            currentEditingId = ipoId;
            window.__lastSavedBrandNewIpoId = (isBrandNewIpo && deferNewIpoPoster) ? ipoId : '';

            let posterQueued = Boolean(saveRes && saveRes.allotmentPosterDispatched);
            if (shouldTriggerAllotTgNow && !posterQueued) {
                posterQueued = await triggerAllotmentPosterDispatch(ipoId).catch(() => false);
            }

            let newIpoPosterQueued = Boolean(saveRes && saveRes.newIpoPosterDispatched);
            if (shouldTriggerNewTgNow && !newIpoPosterQueued) {
                newIpoPosterQueued = await triggerNewIpoPosterDispatch(ipoId).catch(() => false);
            }

            if (!silent && !window._isSaveAndSyncTriggered) {
                const tgNotes = [];
                if (!isNowPublished) {
                    tgNotes.push('📝 આ IPO હાલ Draft (Unpublished) તરીકે સેવ થયો છે — Live Website/App પર નહીં દેખાય. "Publish" ટિક કરીને Save કરતાં જ લાઇવ થશે.');
                }
                if (shouldTriggerAllotTgNow) {
                    tgNotes.push('📣 Allotment Out પોસ્ટર Telegram ચેનલમાં ઓટો-પોસ્ટ માટે મોકલી દેવાયું છે (~45 સેકન્ડમાં લાઇવ થશે)!');
                }
                if (shouldTriggerNewTgNow && newIpoPosterQueued) {
                    tgNotes.push('🆕 નવા IPO નો "Important Dates & Details" સ્ક્રીનશોટ Telegram ચેનલમાં ઓટો-પોસ્ટ માટે મોકલી દેવાયો છે (~45 સેકન્ડમાં લાઇવ થશે)!');
                }
                alert(`✓ IPO "${ipoData.name}" successfully saved & synced to cloud!${tgNotes.length ? '\n\n' + tgNotes.join('\n') : ''}`);
            }
            if (closeDrawer) {
                toggleDrawer(false);
            }
            await loadAdminDashboard();
            return ipoId;
    };

    const manageForm = document.getElementById('manageIpoForm');
    if (manageForm) {
        manageForm.addEventListener('submit', async function(e) {
            e.preventDefault(); // Page reload અટકાવવા માટે
            await window.saveCurrentFormToCloud({ silent: false, closeDrawer: true });
        });
    }
});

// ==========================================
// JSONBIN.IO CLOUD SYNC FUNCTIONS (+ WORKER EDGE FALLBACK)
// ==========================================
async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

const MAX_JSONBIN_BYTES = 90000;

function byteLengthUtf8(str) {
    return new TextEncoder().encode(String(str || '')).length;
}

function sortIpoIdsForJsonBin(dbData) {
    return Object.keys(dbData || {}).sort((a, b) => {
        const ia = dbData[a] || {};
        const ib = dbData[b] || {};
        const priority = (x) => {
            const hasOpen = x.openDate && x.openDate !== 'N/A';
            const hasList = x.listingDate && x.listingDate !== 'N/A';
            const isOut = Boolean(x.isAllotmentOut);
            return (!isOut || !hasList || !hasOpen) ? 2 : 1;
        };
        const pa = priority(ia);
        const pb = priority(ib);
        if (pa !== pb) return pb - pa;
        const da = String(ia.openDate || ia.closeDate || ia.listingDate || ia.lastUpdated || '');
        const db = String(ib.openDate || ib.closeDate || ib.listingDate || ib.lastUpdated || '');
        return db.localeCompare(da);
    });
}

function fitJsonBinPayload(dbData, envelopeExtras = {}, maxBytes = MAX_JSONBIN_BYTES) {
    const build = (iposObj) => ({
        ...envelopeExtras,
        ipos: iposObj,
        updatedAt: new Date().toISOString()
    });
    const fits = (obj) => byteLengthUtf8(JSON.stringify(obj)) <= maxBytes;

    const working = {};
    for (const [k, v] of Object.entries(dbData || {})) {
        if (v && typeof v === 'object') working[k] = { ...v };
    }

    let candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: false, tier: 0 };

    // Tier 1: Omit default false manual* flags & empty strings
    for (const id of Object.keys(working)) {
        const o = working[id];
        for (const k of Object.keys(o)) {
            if (o[k] === null || o[k] === undefined || o[k] === '' || (k.startsWith('manual') && o[k] === false)) {
                delete o[k];
            }
        }
    }
    candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: true, tier: 1 };

    // Tier 2: Trim long 'about' summaries to stay safely under JSONBin's 100KB ceiling
    const prioritized = sortIpoIdsForJsonBin(working);
    for (let i = prioritized.length - 1; i >= 0; i--) {
        const o = working[prioritized[i]];
        if (typeof o.about === 'string' && o.about.length > 160) {
            o.about = o.about.slice(0, 157).trim() + '...';
            candidate = build(working);
            if (fits(candidate)) return { payload: candidate, compacted: true, tier: 2 };
        }
    }

    // Tier 3: Strip bulky archival tables on oldest listed IPOs
    for (let i = prioritized.length - 1; i >= 0; i--) {
        const o = working[prioritized[i]];
        for (const heavyKey of ['about', 'subApps', 'customLots', 'fin', 'valuation']) {
            delete o[heavyKey];
        }
        candidate = build(working);
        if (fits(candidate)) return { payload: candidate, compacted: true, tier: 3 };
    }

    // Tier 4: Retain newest/active IPOs that fit within 90KB JSONBin window
    while (prioritized.length > 1) {
        const oldestId = prioritized.pop();
        delete working[oldestId];
        candidate = build(working);
        if (fits(candidate)) return { payload: candidate, compacted: true, tier: 4 };
    }

    return { payload: build(working), compacted: true, tier: 4 };
}

async function fetchAdminDataFromCloud({ strictCloud = false } = {}) {
    window._lastCloudFetchOk = false;
    window._lastCloudFetchSource = 'none';

    const tryWorkerCloudData = async () => {
        const wRes = await fetchWithTimeout(`${SYNC_WORKER_URL}/cloud-data?_t=${Date.now()}`, {
            cache: 'no-store'
        }, 8000);
        if (wRes.ok) {
            const wJson = await wRes.json();
            if (wJson && wJson.ok && wJson.ipos && typeof wJson.ipos === 'object' && Object.keys(wJson.ipos).length > 0) {
                localStorage.setItem('live_ipo_master_cloud_data', JSON.stringify(wJson.ipos));
                window._lastCloudFetchOk = true;
                window._lastCloudFetchSource = 'worker';
                return wJson.ipos;
            }
        }
        return null;
    };

    const tryDirectJsonBin = async () => {
        const response = await fetchWithTimeout(`https://api.jsonbin.io/v3/b/${ADMIN_BIN_ID}/latest?t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'X-Master-Key': ADMIN_API_KEY }
        }, 8000);
        if (response.ok) {
            const result = await response.json();
            if (result.record && result.record.ghToken) {
                window._cloudToken = result.record.ghToken;
            }
            const cloudData = result.record && (result.record.ipos || result.record);
            if (cloudData && typeof cloudData === 'object' && Object.keys(cloudData).length > 0) {
                localStorage.setItem('live_ipo_master_cloud_data', JSON.stringify(cloudData));
                window._lastCloudFetchOk = true;
                window._lastCloudFetchSource = 'jsonbin';
                return cloudData;
            }
        }
        return null;
    };

    // Prefer Hybrid Worker endpoint first when hybridArchive is live (reads full GitHub archive + JSONBin overlay)
    const preferWorker = Boolean(window._workerHealth && window._workerHealth.hybridArchive);
    if (preferWorker) {
        try {
            const fromWorker = await tryWorkerCloudData();
            if (fromWorker) return fromWorker;
        } catch (wErr) {
            console.warn("Worker /cloud-data read failed, falling back to direct JSONBin:", wErr.message || wErr);
        }
        try {
            const fromBin = await tryDirectJsonBin();
            if (fromBin) return fromBin;
        } catch (err) {
            console.warn("Direct JSONBin read fallback failed:", err.message || err);
        }
    } else {
        try {
            const fromBin = await tryDirectJsonBin();
            if (fromBin) return fromBin;
        } catch (err) {
            console.warn("Direct JSONBin read failed, trying Cloudflare Worker fallback:", err.message || err);
        }
        try {
            const fromWorker = await tryWorkerCloudData();
            if (fromWorker) return fromWorker;
        } catch (wErr) {
            console.warn("Worker /cloud-data fallback unavailable:", wErr.message || wErr);
        }
    }

    if (strictCloud) {
        throw new Error('ક્લાઉડ ડેટાબેઝ (JSONBin) સાથે કનેક્ટ થઈ શક્યું નથી. જૂના લોકલ ડેટાથી ક્લાઉડ ઓવરરાઈટ ન થાય તે માટે પ્રક્રિયા રોકી દેવામાં આવી છે — થોડીવાર પછી ફરી પ્રયાસ કરો.');
    }

    let local = null;
    try {
        local = JSON.parse(localStorage.getItem('live_ipo_master_cloud_data'));
    } catch (_) {}
    if (local && Object.keys(local).length > 0) return local;

    // Default Fallback
    return {
        "PSL": {
            id: "PSL",
            name: "Purple Style Labs IPO Details",
            logo: "https://www.liveipo.in/liveipo_logo.jpg",
            type: "Mainboard",
            priceBand: "546 to 575",
            lotRaw: 26,
            lotSize: "26 Shares",
            openDate: "2026-08-31",
            closeDate: "2026-09-02",
            allotmentDate: "2026-09-03",
            listingDate: "2026-09-07",
            gmp: "50",
            isAllotmentOut: false
        }
    };
}

async function saveAdminDataToCloud(dbData, { upsertMeta = null } = {}) {
    if (upsertMeta && upsertMeta.action === 'upsert' && upsertMeta.ipoId) {
        const nowIso = new Date().toISOString();
        if (dbData[upsertMeta.ipoId]) dbData[upsertMeta.ipoId].lastUpdated = nowIso;
        if (upsertMeta.ipoData) upsertMeta.ipoData.lastUpdated = nowIso;
    }
    localStorage.setItem('live_ipo_master_cloud_data', JSON.stringify(dbData));

    const envelopeExtras = {};
    if (window._cloudToken) {
        envelopeExtras.ghToken = window._cloudToken;
    }

    const tryWorkerUpsert = async () => {
        const headers = getAdminAuthHeaders({ 'Content-Type': 'application/json' });

        const body = (upsertMeta && upsertMeta.action)
            ? upsertMeta
            : { action: 'replace', ipos: dbData };

        const wRes = await fetchWithTimeout(`${SYNC_WORKER_URL}/cloud-upsert`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        }, 12000);

        let wJson = {};
        try { wJson = await wRes.json(); } catch (_) {}

        if (wRes.ok && wJson && wJson.ok) {
            if (wJson.ipos && typeof wJson.ipos === 'object') {
                localStorage.setItem('live_ipo_master_cloud_data', JSON.stringify(wJson.ipos));
            }
            return {
                ok: true,
                source: 'worker',
                ipos: wJson.ipos || dbData,
                allotmentPosterDispatched: Boolean(wJson.allotmentPosterDispatched)
            };
        }
        if (wRes.status === 401) {
            localStorage.removeItem(SYNC_ADMIN_PIN_KEY);
            clearAdminSessionAndRedirect(true);
        }
        throw new Error((wJson && wJson.error) || `Worker HTTP ${wRes.status}`);
    };

    const tryDirectJsonBinPut = async () => {
        const { payload, compacted, tier } = fitJsonBinPayload(dbData, envelopeExtras, MAX_JSONBIN_BYTES);
        if (compacted) {
            console.info(`Auto-compacted JSONBin write payload (Tier ${tier}) under 90KB limit.`);
        }
        const res = await fetchWithTimeout(`https://api.jsonbin.io/v3/b/${ADMIN_BIN_ID}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-Master-Key': ADMIN_API_KEY
            },
            body: JSON.stringify(payload)
        }, 9000);
        if (!res.ok) {
            let errText = '';
            try { errText = await res.text(); } catch (_) {}
            throw new Error(`JSONBin HTTP ${res.status}${errText ? ': ' + errText.slice(0, 120) : ''}`);
        }
        return { ok: true, source: 'jsonbin' };
    };

    // Ensure health info is initialized before picking write transport
    const health = (window._workerHealth && window._workerHealth.reachable)
        ? window._workerHealth
        : await checkSyncWorkerHealth().catch(() => ({}));

    let lastErr = null;
    if (health && health.hybridArchive) {
        try {
            return await tryWorkerUpsert();
        } catch (wErr) {
            lastErr = wErr;
            console.warn("Hybrid Worker /cloud-upsert failed, falling back to compacted direct JSONBin:", wErr.message || wErr);
        }
    }

    try {
        return await tryDirectJsonBinPut();
    } catch (firstErr) {
        lastErr = firstErr;
        console.warn("Primary JSONBin save failed, retrying once...", firstErr.message || firstErr);
        await new Promise(r => setTimeout(r, 1000));
        try {
            return await tryDirectJsonBinPut();
        } catch (retryErr) {
            lastErr = retryErr;
            console.warn("Direct JSONBin retry failed:", retryErr.message || retryErr);
        }
    }

    if (!(health && health.hybridArchive)) {
        try {
            return await tryWorkerUpsert();
        } catch (wErr) {
            lastErr = wErr;
            console.warn("Worker /cloud-upsert fallback error:", wErr.message || wErr);
        }
    }

    const detail = lastErr && lastErr.message ? `\n(${lastErr.message})` : '';
    throw new Error(`ક્લાઉડ ડેટાબેઝ (JSONBin / GitHub) પર ડેટા સેવ થઈ શક્યો નથી. ઇન્ટરનેટ / VPN અથવા Cloudflare Worker (/cloud-upsert) અપડેટ ચકાસો.${detail}`);
}

// ==========================================
// IPO સ્ટેટસ નક્કી કરવા માટેનું કોમન ફંક્શન
// ==========================================
function parseLocalIsoDate(dateStr) {
    if (!dateStr) return null;
    const s = String(dateStr).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d;
}

function getIpoStatus(openStr, closeStr, allotStr, listStr, isAllotmentOut) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const openDate = parseLocalIsoDate(openStr);
    const closeDate = parseLocalIsoDate(closeStr);
    const allotDate = parseLocalIsoDate(allotStr);
    const listDate = parseLocalIsoDate(listStr);

    // ૧. લિસ્ટિંગ તારીખ વીતી ગઈ હોય તો 'Listed'
    if (listDate && today > listDate) {
        return { text: "Listed", class: "status-listed-slate", rowClass: "row-neutral" };
    }

    // ૨. લિસ્ટિંગનો દિવસ હોય તો 'Listing Today'
    if (listDate && today.getTime() === listDate.getTime()) {
        return { text: "Listing Today 🚀", class: "status-listing-indigo", rowClass: "row-neutral" };
    }

    // ૩. લિસ્ટિંગ પહેલાં જો અલોટમેન્ટ જાહેર થઈ ગયું હોય (Checkbox Tick હોય)
    if (isAllotmentOut === true) {
        return { text: "Allotment Out 🎉", class: "status-allotment-parrot", rowClass: "row-neutral" };
    }

    // ૪. ક્લોઝિંગનો દિવસ (ક્લોઝ ડેટના દિવસે રાત્રે 12:00 વાગ્યાથી આખો દિવસ 'Closing Today')
    if (closeDate && today.getTime() === closeDate.getTime()) {
        return { text: "Closing Today ⏳", class: "status-closing-today", rowClass: "row-live" };
    }

    // ૫. Bidding ચાલુ હોય (ઓપન ડેટથી ક્લોઝ ડેટ પહેલાં સુધી 'Live')
    if (openDate && closeDate && today >= openDate && today < closeDate) {
        return { text: "🔴 Live", class: "status-live-green", rowClass: "row-live" };
    }

    // ૫b. આજે અલોટમેન્ટનો દિવસ હોય અને હજુ અલોટમેન્ટ જાહેર ન થયું હોય તો 'Allotment Today ⏳'
    if (allotDate && today.getTime() === allotDate.getTime()) {
        return { text: "Allotment Today ⏳", class: "status-allotment-today", rowClass: "row-allotment-today" };
    }

    // ૬. ક્લોઝ થઈ ગયા પછી લિસ્ટિંગ સુધી 'Allotment Waiting'
    if (closeDate && today > closeDate && (!listDate || today < listDate)) {
        return { text: "Allotment Waiting", class: "status-waiting-amber", rowClass: "row-neutral" };
    }

    // ૭. ઓપન ડેટ પહેલાંનો સમય 'Upcoming'
    if (openDate && today < openDate) {
        return { text: "Upcoming", class: "status-upcoming-orange", rowClass: "row-upcoming" };
    }

    return { text: "Upcoming", class: "status-upcoming-orange", rowClass: "row-upcoming" };
}

// ==========================================
// ડેશબોર્ડ ડેટા લોડ અને ટેબલ રેન્ડર કરવા માટેનું ફંક્શન (વિથ પેજિનેશન અને સર્ચ)
// ==========================================
async function loadAdminDashboard() {
    const tbody = document.getElementById('adminTableBody');
    if (!tbody) return;

    let db = await fetchAdminDataFromCloud();

    tbody.innerHTML = '';
    let total = 0, live = 0, upcoming = 0, allotment = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const ipoList = Object.keys(db).map(key => db[key]).filter(Boolean);
    ipoList.sort((a, b) => {
        const timeA = new Date(a.openDate || a.closeDate || 0).getTime();
        const timeB = new Date(b.openDate || b.closeDate || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        const closeA = new Date(a.closeDate || 0).getTime();
        const closeB = new Date(b.closeDate || 0).getTime();
        return closeB - closeA;
    });

    // ગણતરી કરો કુલ આંકડાઓ
    ipoList.forEach(ipo => {
        total++;
        const openD = ipo.openDate ? new Date(ipo.openDate) : null;
        const closeD = ipo.closeDate ? new Date(ipo.closeDate) : null;
        if (openD) openD.setHours(0, 0, 0, 0);
        if (closeD) closeD.setHours(0, 0, 0, 0);

        if (ipo.isAllotmentOut === true || (closeD && today > closeD)) {
            allotment++;
        } else if (openD && closeD && today >= openD && today <= closeD) {
            live++;
        } else if (openD && today < openD) {
            upcoming++;
        }
    });

    if (document.getElementById('stat_total')) document.getElementById('stat_total').innerText = total;
    if (document.getElementById('stat_live')) document.getElementById('stat_live').innerText = live;
    if (document.getElementById('stat_upcoming')) document.getElementById('stat_upcoming').innerText = upcoming;
    if (document.getElementById('stat_allotment')) document.getElementById('stat_allotment').innerText = allotment;

    // સર્ચ ફિલ્ટર
    let filteredList = ipoList;
    if (adminSearchQuery) {
        const q = adminSearchQuery.toLowerCase();
        filteredList = ipoList.filter(ipo => 
            (ipo.name && ipo.name.toLowerCase().includes(q)) || 
            (ipo.id && ipo.id.toLowerCase().includes(q)) ||
            (ipo.type && ipo.type.toLowerCase().includes(q))
        );
    }

    const totalFiltered = filteredList.length;
    let totalPages = adminPageSize === -1 ? 1 : Math.ceil(totalFiltered / adminPageSize);
    if (totalPages < 1) totalPages = 1;
    if (adminCurrentPage > totalPages) adminCurrentPage = totalPages;
    if (adminCurrentPage < 1) adminCurrentPage = 1;

    const startIndex = adminPageSize === -1 ? 0 : (adminCurrentPage - 1) * adminPageSize;
    const endIndex = adminPageSize === -1 ? totalFiltered : Math.min(startIndex + adminPageSize, totalFiltered);
    const pageItems = filteredList.slice(startIndex, endIndex);

    if (pageItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="14" style="text-align: center; color: #64748b; padding: 25px; font-size: 13px;">કોઈ IPO રેકોર્ડ મળ્યો નથી.</td></tr>`;
    } else {
        pageItems.forEach(ipo => {
            const statusObj = getIpoStatus(ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.listingDate, ipo.isAllotmentOut);
            const isPubChecked = ipo.isPublished !== false ? 'checked' : '';
            const isDraftRow = ipo.isPublished === false;
            const isChecked = ipo.isAllotmentOut === true ? 'checked' : '';
            const isSme = (ipo.type || '').toLowerCase().includes('sme');
            const typeText = isSme ? 'SME' : 'Mainboard';
            const typeColor = isSme ? '#7c3aed' : '#1d4ed8';
            const typeHtml = `<span style="color: ${typeColor}; font-weight: 700; font-size: 12px; background: transparent;">${typeText}</span>`;
            const draftChip = isDraftRow ? ` <span style="background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;padding:1px 5px;border-radius:4px;font-size:9.5px;font-weight:700;white-space:nowrap;">Draft</span>` : '';
            const statusDisplayHtml = isDraftRow
                ? `<span style="background:#f1f5f9;color:#475569;border:1px dashed #94a3b8;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;">📝 Draft</span>`
                : `<span class="${statusObj.class}">${statusObj.text}</span>`;

            tbody.innerHTML += `
                <tr class="${isDraftRow ? 'row-neutral row-draft' : statusObj.rowClass}">
                    <td style="text-align: center;"><strong>${ipo.id}</strong></td>
                    <td style="text-align: left; padding-left: 8px;">
                        <span onclick="editIpo('${ipo.id}')" style="color: #1d4ed8; font-weight: 600; cursor: pointer; text-decoration: none;" title="Click for Full Edit">${ipo.name}</span>${draftChip}
                    </td>
                    <td style="text-align: center;">${typeHtml}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.openDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.closeDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.allotmentDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.listingDate)}</td>
                    <td style="text-align: center; font-weight: bold;">₹${ipo.priceBand || '-'}</td>
                    <td style="text-align: center;">${ipo.lotSize || (ipo.lotRaw + ' Shares')}</td>
                    <td style="text-align: center;">
                        <input type="text" id="dash_gmp_${ipo.id}" value="${ipo.gmp || ''}" placeholder="0" style="width: 48px; padding: 3px 4px; text-align: center; font-weight: 700; font-size: 11px; color: ${parseFloat(ipo.gmp) < 0 ? '#dc2626' : (parseFloat(ipo.gmp) > 0 ? '#16a34a' : '#64748b')}; border: 1px solid #cbd5e1; border-radius: 4px;">
                    </td>
                    <td style="text-align: center;">
                        <input type="checkbox" id="dash_pub_${ipo.id}" ${isPubChecked} title="Publish on Live Website & App" aria-label="Publish ${ipo.name}" style="width: 15px; height: 15px; margin: 0; cursor: pointer; accent-color: #16a34a; vertical-align: middle;">
                    </td>
                    <td style="text-align: center;">
                        <input type="checkbox" id="dash_allot_${ipo.id}" ${isChecked} title="Mark Allotment Out" aria-label="Allotment Out ${ipo.name}" style="width: 15px; height: 15px; margin: 0; cursor: pointer; accent-color: #7c3aed; vertical-align: middle;">
                    </td>
                    <td style="text-align: center;">
                        ${statusDisplayHtml}
                    </td>
                    <td style="text-align: center;">
                        <div class="action-btns">
                            <button type="button" onclick="quickSaveFromDashboard('${ipo.id}')" class="btn-action-edit btn-action-icon" style="background: #166534; color: #fff;" title="Save GMP, Publish & Allotment" aria-label="Save GMP, Publish & Allotment">💾</button>
                            <button type="button" onclick="editIpo('${ipo.id}')" class="btn-action-edit btn-action-icon" title="Edit IPO Details" aria-label="Edit IPO Details">✏️</button>
                            <button type="button" onclick="syncSingleIpo('${ipo.id}')" class="btn-action-edit btn-action-icon" style="background: #0284c7; color: #fff;" title="Auto-Sync Data from Chittorgarh" aria-label="Auto-Sync Data">⚡</button>
                            <button type="button" onclick="deleteIpo('${ipo.id}')" class="btn-action-del btn-action-icon" title="Delete IPO" aria-label="Delete IPO">🗑️</button>
                        </div>
                    </td>
                </tr>
            `;
        });
    }

    // પેજિનેશન કંટ્રોલ અને માહિતી અપડેટ કરો
    const infoEl = document.getElementById('adminPaginationInfo');
    if (infoEl) {
        if (totalFiltered === 0) {
            infoEl.innerText = 'Showing 0 to 0 of 0 IPOs';
        } else {
            infoEl.innerText = `Showing ${startIndex + 1} to ${endIndex} of ${totalFiltered} IPOs (Page ${adminCurrentPage} of ${totalPages})`;
        }
    }

    const controlsEl = document.getElementById('adminPaginationControls');
    if (controlsEl) {
        if (adminPageSize === -1 || totalPages <= 1) {
            controlsEl.innerHTML = '';
        } else {
            let btnsHtml = '';
            btnsHtml += `<button type="button" onclick="setAdminPage(1)" ${adminCurrentPage === 1 ? 'disabled' : ''} title="First Page">⏮ First</button>`;
            btnsHtml += `<button type="button" onclick="setAdminPage(${adminCurrentPage - 1})" ${adminCurrentPage === 1 ? 'disabled' : ''} title="Previous Page">◀ Prev</button>`;

            const maxVisible = 5;
            let startP = Math.max(1, adminCurrentPage - Math.floor(maxVisible / 2));
            let endP = Math.min(totalPages, startP + maxVisible - 1);
            if (endP - startP + 1 < maxVisible) {
                startP = Math.max(1, endP - maxVisible + 1);
            }

            for (let p = startP; p <= endP; p++) {
                btnsHtml += `<button type="button" class="${p === adminCurrentPage ? 'active' : ''}" onclick="setAdminPage(${p})">${p}</button>`;
            }

            btnsHtml += `<button type="button" onclick="setAdminPage(${adminCurrentPage + 1})" ${adminCurrentPage === totalPages ? 'disabled' : ''} title="Next Page">Next ▶</button>`;
            btnsHtml += `<button type="button" onclick="setAdminPage(${totalPages})" ${adminCurrentPage === totalPages ? 'disabled' : ''} title="Last Page">Last ⏭</button>`;

            controlsEl.innerHTML = btnsHtml;
        }
    }
}

// પેજ સાઈઝ બદલવા માટેનું ફંક્શન
window.changeAdminPageSize = function(val) {
    adminPageSize = parseInt(val);
    adminCurrentPage = 1;
    loadAdminDashboard();
};

// પેજ નંબર બદલવા માટેનું ફંક્શન
window.setAdminPage = function(pageNum) {
    adminCurrentPage = pageNum;
    loadAdminDashboard();
    const section = document.getElementById('masterRecordSection');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// એડમિન સર્ચ ફંક્શન
window.handleAdminSearch = function(val) {
    adminSearchQuery = (val || '').trim();
    adminCurrentPage = 1;
    loadAdminDashboard();
};

// Shared Telegram poster workflow dispatcher (uses Cloudflare Worker if available, else stored GitHub PAT)
async function dispatchPosterWorkflowFromAdmin(workerEndpoint, workflowFile, { targetIpoId = '', forcePost = false } = {}) {
    const cleanId = String(targetIpoId || '').trim().toUpperCase();
    try {
        const transport = await ensureSyncTransport();
        if (transport.mode === 'worker') {
            const headers = getAdminAuthHeaders({ 'Content-Type': 'application/json' });
            const body = { forcePost: Boolean(forcePost) };
            if (cleanId) body.targetIpoId = cleanId;
            const res = await fetchWithTimeout(`${SYNC_WORKER_URL}${workerEndpoint}`, {
                method: 'POST',
                headers,
                body: JSON.stringify(body)
            }, 8000);
            return res.ok;
        }
        const activeToken = (transport.token || getStoredGithubToken() || '').trim();
        if (!activeToken) return false;
        const inputs = { force_post: Boolean(forcePost) };
        if (cleanId) inputs.target_ipo_id = cleanId;
        const ghRes = await fetchWithTimeout(`https://api.github.com/repos/${GH_OWNER_REPO}/actions/workflows/${workflowFile}/dispatches`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${activeToken}`,
                'Accept': 'application/vnd.github+json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ ref: 'main', inputs })
        }, 8000);
        return ghRes.status === 204 || ghRes.ok;
    } catch (_) {
        return false;
    }
}

async function triggerAllotmentPosterDispatch(ipoId, forcePost = false) {
    const cleanId = String(ipoId || '').trim().toUpperCase();
    if (!cleanId) return false;
    return dispatchPosterWorkflowFromAdmin('/dispatch-allotment-poster', 'ipo-allotment-poster-telegram.yml', {
        targetIpoId: cleanId,
        forcePost
    });
}

async function triggerNewIpoPosterDispatch(ipoId, forcePost = false) {
    const cleanId = String(ipoId || '').trim().toUpperCase();
    if (!cleanId) return false;
    return dispatchPosterWorkflowFromAdmin('/dispatch-new-ipo-poster', 'ipo-new-poster-telegram.yml', {
        targetIpoId: cleanId,
        forcePost
    });
}

window.triggerSubscriptionPosterManual = async function(event) {
    if (event) event.preventDefault();
    const btn = document.getElementById('btnSubTgNow');
    const lbl = document.getElementById('subTgBtnText');
    if (btn) btn.disabled = true;
    if (lbl) lbl.innerText = 'Sending...';
    try {
        const forcePost = confirm('બધા Live અને Closing Today IPOs ના Subscription સ્ક્રીનશોટ Telegram માં મોકલવા છે?\n\nOK = આજે પહેલેથી પોસ્ટ ન થયા હોય તે મોકલો (અથવા ફરી મોકલવા Force માટે).');
        if (!forcePost) return;
        const ok = await dispatchPosterWorkflowFromAdmin('/dispatch-sub-poster', 'ipo-sub-poster-telegram.yml', {
            forcePost: false
        });
        if (ok) {
            alert('📨 બધા Live અને Closing Today IPOs ના Subscription પોસ્ટર Telegram પર મોકલવાની પ્રક્રિયા શરૂ થઈ ગઈ છે! (~45-90 સેકન્ડમાં ચેનલમાં આવી જશે.)');
        } else {
            alert('❌ Telegram Poster મોકલવામાં સમસ્યા આવી. Cloudflare Worker / GitHub Token ચકાસો.');
        }
    } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.innerText = 'Post TG Sub';
    }
};

// ડેશબોર્ડ ટેબલ પરથી જ ડાયરેક્ટ GMP અને અલોટમેન્ટ સેવ કરવા માટે
async function quickSaveFromDashboard(ipoId) {
    try {
        let dbData = await fetchAdminDataFromCloud({ strictCloud: true });
        if (!dbData[ipoId]) return;

        const wasPublished = Boolean(dbData[ipoId].isPublished !== false);
        const wasAllotmentOut = Boolean(dbData[ipoId].isAllotmentOut);
        const wasAwaitingNewTg = Boolean(dbData[ipoId].awaitingNewIpoTelegram && !dbData[ipoId].newIpoPosterSent);
        const gmpInput = document.getElementById(`dash_gmp_${ipoId}`);
        const pubCheckbox = document.getElementById(`dash_pub_${ipoId}`);
        const allotCheckbox = document.getElementById(`dash_allot_${ipoId}`);

        if (gmpInput) dbData[ipoId].gmp = gmpInput.value.trim();
        if (pubCheckbox) dbData[ipoId].isPublished = pubCheckbox.checked;
        if (allotCheckbox) dbData[ipoId].isAllotmentOut = allotCheckbox.checked;
        const isNowPublished = Boolean(dbData[ipoId].isPublished !== false);
        const isNowAllotmentOut = Boolean(dbData[ipoId].isAllotmentOut);
        const shouldFireNewTg = Boolean(isNowPublished && wasAwaitingNewTg);
        const shouldFireAllotTg = Boolean(isNowPublished && isNowAllotmentOut && (!wasAllotmentOut || !wasPublished));
        if (shouldFireNewTg) {
            dbData[ipoId].awaitingNewIpoTelegram = false;
            dbData[ipoId].newIpoPosterSent = true;
        }

        const saveRes = await saveAdminDataToCloud(dbData, {
            upsertMeta: { action: 'upsert', ipoId, ipoData: dbData[ipoId], deferNewIpoPoster: !isNowPublished }
        });

        let posterQueued = Boolean(saveRes && saveRes.allotmentPosterDispatched);
        if (shouldFireAllotTg && !posterQueued) {
            posterQueued = await triggerAllotmentPosterDispatch(ipoId).catch(() => false);
        }
        let newPosterQueued = Boolean(saveRes && saveRes.newIpoPosterDispatched);
        if (shouldFireNewTg && !newPosterQueued) {
            newPosterQueued = await triggerNewIpoPosterDispatch(ipoId).catch(() => false);
        }

        const notes = [];
        if (!isNowPublished) notes.push('📝 Status: Draft (Unpublished) — Website/App પરથી છુપાવેલ છે.');
        if (shouldFireAllotTg) notes.push('📣 Allotment Out પોસ્ટર Telegram ચેનલમાં ઓટો-પોસ્ટ માટે મોકલી દેવાયું છે (~45 સેકન્ડમાં લાઇવ થશે)!');
        if (shouldFireNewTg && newPosterQueued) notes.push('🆕 નવા IPO પોસ્ટર Telegram ચેનલમાં મોકલી દેવાયું છે!');
        alert(`✓ IPO "${dbData[ipoId].name}" સફળતાપૂર્વક ક્લાઉડ પર અપડેટ થઈ ગયો છે!${notes.length ? '\n\n' + notes.join('\n') : ''}`);
        await loadAdminDashboard();
    } catch (err) {
        alert(`❌ ક્લાઉડ અપડેટ નિષ્ફળ:\n${err.message}`);
    }
}

// ડ્રોઅર ઓપન/ક્લોઝ કરવા માટે
function toggleDrawer(show) {
    const drawer = document.getElementById('ipoFormDrawer');
    if (drawer) {
        drawer.style.display = show ? 'block' : 'none';
        if (show) window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

// બટન ક્લિક થતાં ફોર્મ ખોલવા માટેનું મુખ્ય ફંક્શન (+ Add New IPO)
function openAddDrawer() {
    const form = document.getElementById('manageIpoForm');
    if (form) form.reset();
    
    currentEditingId = null;
    isManualId = false;
    const admId = document.getElementById('adm_id');
    if (admId) {
        admId.value = '';
        admId.readOnly = false;
    }

    // નવા IPO વખતે પર્સન્ટેજ અને ચિતોડગઢ કી બોક્સ ખાલી રાખવા
    if (document.getElementById('res_qib')) document.getElementById('res_qib').value = '';
    if (document.getElementById('res_nii')) document.getElementById('res_nii').value = '';
    if (document.getElementById('res_retail')) document.getElementById('res_retail').value = '';
    if (document.getElementById('adm_chittorgarhKey')) document.getElementById('adm_chittorgarhKey').value = '';
    if (document.getElementById('formFetchStatus')) {
        document.getElementById('formFetchStatus').style.display = 'none';
        document.getElementById('formFetchStatus').innerText = '';
    }

    // વેલ્યુએશન રેશિયો બોક્સ ખાલી કરવા
    ['val_eps', 'val_pe', 'val_ronw', 'val_nav', 'val_ebitda', 'val_pat'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    // ડિફોલ્ટ લોટ ઇનપુટ રીસેટ અને ગણતરી અપડેટ
    if (document.getElementById('lot_retail')) document.getElementById('lot_retail').value = 1;
    if (document.getElementById('lot_shni')) document.getElementById('lot_shni').value = 14;
    if (document.getElementById('lot_bhni')) document.getElementById('lot_bhni').value = 68;
    updateLotCalculations();

    // મેન્યુઅલ લોક ચેકબોક્સ અનચેક કરવા (નવા IPO માટે ઓટો-સિંક ચાલુ રહે)
    ['lock_manual_basic', 'lock_manual_dates', 'lock_manual_issue', 'lock_manual_lots', 'lock_manual_fin', 'lock_manual_val', 'lock_manual_sub', 'lock_manual_listing', 'lock_manual_contact', 'lock_manual_all'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.checked = false;
    });
    ['adm_bseCode', 'adm_nseCode', 'adm_isinCode', 'adm_mcScId', 'adm_listingPriceNse', 'adm_listingPriceBse', 'adm_cc_name', 'adm_cc_address', 'adm_cc_phone', 'adm_cc_email', 'adm_cc_web', 'adm_rhpLink', 'adm_anchorLink'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const pubEl = document.getElementById('adm_isPublished');
    if (pubEl) pubEl.checked = false; // Brand-new IPO starts as Draft until explicitly ticked!

    const drawerTitle = document.getElementById('drawerTitle');
    if (drawerTitle) drawerTitle.innerText = '➕ Add New IPO Complete Profile';
    updateAdminSaveButtonLabel();
    
    toggleDrawer(true);
}

window.updateAdminSaveButtonLabel = function() {
    const saveBtn = document.getElementById('saveBtn');
    const pubChecked = Boolean(document.getElementById('adm_isPublished')?.checked);
    if (!saveBtn) return;
    if (currentEditingId) {
        saveBtn.innerText = pubChecked ? 'Update & Publish IPO' : 'Update IPO (Draft)';
    } else {
        saveBtn.innerText = pubChecked ? '💾 Save & Publish IPO' : '📝 Save as Draft';
    }
};

// એડિટ કરવા માટે
async function editIpo(id) {
    let db = await fetchAdminDataFromCloud();
    const ipo = db[id];
    if (!ipo) return;

    currentEditingId = id;
    isManualId = true;
    const admIdEl = document.getElementById('adm_id');
    if (admIdEl) {
        admIdEl.value = ipo.id;
        admIdEl.readOnly = false; // હવે એડિટ કરી શકાય છે!
    }
    document.getElementById('adm_name').value = ipo.name || '';
    document.getElementById('adm_logo').value = ipo.logo || '';
    document.getElementById('adm_type').value = ipo.type || 'Mainboard';
    document.getElementById('adm_about').value = ipo.about || '';
    
    if (document.getElementById('adm_isPublished')) document.getElementById('adm_isPublished').checked = ipo.isPublished !== false;
    document.getElementById('adm_isAllotmentOut').checked = ipo.isAllotmentOut || false;
    updateAdminSaveButtonLabel();
    document.getElementById('adm_allotmentLink').value = ipo.registrarUrl || '';
    syncRegistrarDropdownSelection(ipo.registrarUrl || '', ipo.regName || '', ipo.regWeb || '');
    if (document.getElementById('adm_cc_name')) document.getElementById('adm_cc_name').value = ipo.companyContactName || '';
    if (document.getElementById('adm_cc_address')) document.getElementById('adm_cc_address').value = ipo.companyContactAddress || '';
    if (document.getElementById('adm_cc_phone')) document.getElementById('adm_cc_phone').value = ipo.companyContactPhone || '';
    if (document.getElementById('adm_cc_email')) document.getElementById('adm_cc_email').value = ipo.companyContactEmail || '';
    if (document.getElementById('adm_cc_web')) document.getElementById('adm_cc_web').value = ipo.companyContactWebsite || '';
    if (document.getElementById('adm_rhpLink')) document.getElementById('adm_rhpLink').value = ipo.rhpLink || ipo.drhpLink || '';
    if (document.getElementById('adm_anchorLink')) document.getElementById('adm_anchorLink').value = ipo.anchorLink || '';

    if (ipo.priceBand) {
        const parts = ipo.priceBand.split('to');
        if (parts.length === 2) {
            document.getElementById('adm_priceStart').value = parts[0].trim();
            document.getElementById('adm_priceEnd').value = parts[1].trim();
        } else {
            document.getElementById('adm_priceStart').value = ipo.priceBand;
        }
    }

    document.getElementById('adm_cutOff').value = ipo.cutOff || '';
    document.getElementById('adm_lotRaw').value = ipo.lotRaw || '';
    document.getElementById('adm_faceValue').value = ipo.faceValue || '';
    document.getElementById('adm_empDiscount').value = ipo.empDiscount || '';
    document.getElementById('adm_totalSize').value = ipo.totalSize || '';
    document.getElementById('adm_freshissue').value = ipo.freshIssue || '';
    document.getElementById('adm_ofs').value = ipo.ofs || '';
    document.getElementById('adm_listingAt').value = ipo.listingAt || '';
    if (document.getElementById('adm_bseCode')) document.getElementById('adm_bseCode').value = ipo.bseCode || '';
    if (document.getElementById('adm_nseCode')) document.getElementById('adm_nseCode').value = ipo.nseCode || '';
    if (document.getElementById('adm_isinCode')) document.getElementById('adm_isinCode').value = ipo.isinCode || '';
    if (document.getElementById('adm_mcScId')) document.getElementById('adm_mcScId').value = ipo.mcScId || '';
    if (document.getElementById('adm_listingPriceNse')) document.getElementById('adm_listingPriceNse').value = ipo.listingPriceNse || '';
    if (document.getElementById('adm_listingPriceBse')) document.getElementById('adm_listingPriceBse').value = ipo.listingPriceBse || '';
    
    if (ipo.listingAt) {
        document.getElementById('ex_bse').checked = ipo.listingAt.includes('BSE');
        document.getElementById('ex_nse').checked = ipo.listingAt.includes('NSE');
    }

    document.getElementById('adm_openDate').value = ipo.openDate || '';
    document.getElementById('adm_closeDate').value = ipo.closeDate || '';
    document.getElementById('adm_allotmentDate').value = ipo.allotmentDate || '';
    document.getElementById('adm_listingDate').value = ipo.listingDate || '';
    document.getElementById('adm_gmp').value = ipo.gmp || '';
    document.getElementById('adm_estPrice').value = ipo.estPrice || '';
    document.getElementById('adm_bookProfit').value = ipo.bookProfit || '';
    
    // Chittorgarh Key લોડ કરવા માટે
    if (document.getElementById('adm_chittorgarhKey')) {
        document.getElementById('adm_chittorgarhKey').value = ipo.chittorgarhKey || ipo.chittorgarh_key || '';
    }
    if (document.getElementById('formFetchStatus')) {
        document.getElementById('formFetchStatus').style.display = 'none';
        document.getElementById('formFetchStatus').innerText = '';
    }

    // એડિટ વખતે રિઝર્વેશન પર્સન્ટેજ બોક્સમાં ભરવા માટે
    if (ipo.reservation) {
        const parsePctVal = (pct) => {
            const n = parseFloat(pct);
            return !isNaN(n) ? n : '';
        };
        ipo.reservation.forEach(r => {
            if (r.category === "QIB" && document.getElementById('res_qib')) {
                document.getElementById('res_qib').value = parsePctVal(r.percentage);
            }
            if (r.category === "NII (HNI)" && document.getElementById('res_nii')) {
                document.getElementById('res_nii').value = parsePctVal(r.percentage);
            }
            if (r.category === "Retail" && document.getElementById('res_retail')) {
                document.getElementById('res_retail').value = parsePctVal(r.percentage);
            }
        });
    }

    // એડિટ વખતે સબસ્ક્રિપ્શન શેર ડેટા ઇનપુટ બોક્સમાં ભરવા માટે
    if (ipo.subShares) {
        ipo.subShares.forEach(row => {
            if (row.cat === "QIB" && document.getElementById('sub_qib_off')) { document.getElementById('sub_qib_off').value = row.off; document.getElementById('sub_qib_app').value = row.app; }
            if (row.cat === "NII" && document.getElementById('sub_nii_off')) { document.getElementById('sub_nii_off').value = row.off; document.getElementById('sub_nii_app').value = row.app; }
            if (row.cat === "B-NII(₹10L+)" && document.getElementById('sub_bnii_off')) { document.getElementById('sub_bnii_off').value = row.off; document.getElementById('sub_bnii_app').value = row.app; }
            if (row.cat === "S-NII(₹2-10L)" && document.getElementById('sub_snii_off')) { document.getElementById('sub_snii_off').value = row.off; document.getElementById('sub_snii_app').value = row.app; }
            if (row.cat === "Retail" && document.getElementById('sub_retail_off')) { document.getElementById('sub_retail_off').value = row.off; document.getElementById('sub_retail_app').value = row.app; }
            if (row.cat === "Employee" && document.getElementById('sub_emp_off')) { document.getElementById('sub_emp_off').value = row.off; document.getElementById('sub_emp_app').value = row.app; }
            if (row.cat === "Shareholder" && document.getElementById('sub_sh_off')) { document.getElementById('sub_sh_off').value = row.off; document.getElementById('sub_sh_app').value = row.app; }
        });
    }

    // એડિટ વખતે એપ્લિકેશન બ્રેકઅપ ડેટા બોક્સમાં ભરવા માટે
    if (ipo.subApps) {
        ipo.subApps.forEach(row => {
            if (row.cat === "B-NII(₹10L+)" && document.getElementById('app_bnii_off')) { document.getElementById('app_bnii_off').value = row.off; document.getElementById('app_bnii_app').value = row.app; }
            if (row.cat === "S-NII(₹2-10L)" && document.getElementById('app_snii_off')) { document.getElementById('app_snii_off').value = row.off; document.getElementById('app_snii_app').value = row.app; }
            if (row.cat === "Retail" && document.getElementById('app_retail_off')) { document.getElementById('app_retail_off').value = row.off; document.getElementById('app_retail_app').value = row.app; }
        });
    }

    if (ipo.fin) {
        if (ipo.fin.fy24) { 
            if (document.getElementById('fin_24_yr')) document.getElementById('fin_24_yr').value = ipo.fin.fy24.yr || 'FY-2024';
            document.getElementById('fin_24_ast').value = (ipo.fin.fy24.ast !== '-' ? ipo.fin.fy24.ast : '') || ''; 
            document.getElementById('fin_24_rev').value = (ipo.fin.fy24.rev !== '-' ? ipo.fin.fy24.rev : '') || ''; 
            document.getElementById('fin_24_exp').value = (ipo.fin.fy24.exp !== '-' ? ipo.fin.fy24.exp : '') || ''; 
            document.getElementById('fin_24_prf').value = (ipo.fin.fy24.prf !== '-' ? ipo.fin.fy24.prf : '') || ''; 
        }
        if (ipo.fin.fy25) { 
            if (document.getElementById('fin_25_yr')) document.getElementById('fin_25_yr').value = ipo.fin.fy25.yr || 'FY-2025';
            document.getElementById('fin_25_ast').value = (ipo.fin.fy25.ast !== '-' ? ipo.fin.fy25.ast : '') || ''; 
            document.getElementById('fin_25_rev').value = (ipo.fin.fy25.rev !== '-' ? ipo.fin.fy25.rev : '') || ''; 
            document.getElementById('fin_25_exp').value = (ipo.fin.fy25.exp !== '-' ? ipo.fin.fy25.exp : '') || ''; 
            document.getElementById('fin_25_prf').value = (ipo.fin.fy25.prf !== '-' ? ipo.fin.fy25.prf : '') || ''; 
        }
        if (ipo.fin.fy26) { 
            if (document.getElementById('fin_26_yr')) document.getElementById('fin_26_yr').value = ipo.fin.fy26.yr || 'FY-2026';
            document.getElementById('fin_26_ast').value = (ipo.fin.fy26.ast !== '-' ? ipo.fin.fy26.ast : '') || ''; 
            document.getElementById('fin_26_rev').value = (ipo.fin.fy26.rev !== '-' ? ipo.fin.fy26.rev : '') || ''; 
            document.getElementById('fin_26_exp').value = (ipo.fin.fy26.exp !== '-' ? ipo.fin.fy26.exp : '') || ''; 
            document.getElementById('fin_26_prf').value = (ipo.fin.fy26.prf !== '-' ? ipo.fin.fy26.prf : '') || ''; 
        }
        const junData = ipo.fin.jun26 || ipo.fin.latest;
        if (junData) {
            if (document.getElementById('fin_jun_yr')) document.getElementById('fin_jun_yr').value = junData.yr || '30 Jun 2026';
            document.getElementById('fin_jun_ast').value = (junData.ast !== '-' ? junData.ast : '') || ''; 
            document.getElementById('fin_jun_rev').value = (junData.rev !== '-' ? junData.rev : '') || ''; 
            document.getElementById('fin_jun_exp').value = (junData.exp !== '-' ? junData.exp : '') || ''; 
            document.getElementById('fin_jun_prf').value = (junData.prf !== '-' ? junData.prf : '') || ''; 
        } else {
            if (document.getElementById('fin_jun_yr')) document.getElementById('fin_jun_yr').value = '30 Jun 2026';
            document.getElementById('fin_jun_ast').value = ''; 
            document.getElementById('fin_jun_rev').value = ''; 
            document.getElementById('fin_jun_exp').value = ''; 
            document.getElementById('fin_jun_prf').value = ''; 
        }
    }

    // Valuation Ratios લોડ કરવા
    if (ipo.valuation) {
        if (document.getElementById('val_eps')) document.getElementById('val_eps').value = ipo.valuation.eps || '';
        if (document.getElementById('val_pe')) document.getElementById('val_pe').value = ipo.valuation.pe || '';
        if (document.getElementById('val_ronw')) document.getElementById('val_ronw').value = ipo.valuation.ronw || '';
        if (document.getElementById('val_nav')) document.getElementById('val_nav').value = ipo.valuation.nav || '';
        if (document.getElementById('val_ebitda')) document.getElementById('val_ebitda').value = ipo.valuation.ebitdaMargin || '';
        if (document.getElementById('val_pat')) document.getElementById('val_pat').value = ipo.valuation.patMargin || '';
    } else {
        ['val_eps', 'val_pe', 'val_ronw', 'val_nav', 'val_ebitda', 'val_pat'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
    }

    // Custom Lots લોડ કરવા અને ગણતરી અપડેટ કરવી
    if (ipo.customLots && Array.isArray(ipo.customLots)) {
        ipo.customLots.forEach(cl => {
            const name = (cl.app || '').toLowerCase();
            if (name.includes('retail') && (name.includes('min') || !name.includes('max')) && document.getElementById('lot_retail')) {
                document.getElementById('lot_retail').value = cl.lot || 1;
            } else if ((name.includes('small') || name.includes('s-hni') || name.includes('s-nii')) && (name.includes('min') || !name.includes('max')) && document.getElementById('lot_shni')) {
                document.getElementById('lot_shni').value = cl.lot || 14;
            } else if ((name.includes('big') || name.includes('b-hni') || name.includes('b-nii')) && document.getElementById('lot_bhni')) {
                document.getElementById('lot_bhni').value = cl.lot || 68;
            }
        });
    }
    updateLotCalculations();

    // મેન્યુઅલ લોક ચેકબોક્સ લોડ કરવા
    if (document.getElementById('lock_manual_basic')) document.getElementById('lock_manual_basic').checked = !!ipo.manualBasicInfo;
    if (document.getElementById('lock_manual_dates')) document.getElementById('lock_manual_dates').checked = !!ipo.manualDates;
    if (document.getElementById('lock_manual_issue')) document.getElementById('lock_manual_issue').checked = !!ipo.manualIssueInfo;
    if (document.getElementById('lock_manual_lots')) document.getElementById('lock_manual_lots').checked = !!ipo.manualLots;
    if (document.getElementById('lock_manual_fin')) document.getElementById('lock_manual_fin').checked = !!ipo.manualFin;
    if (document.getElementById('lock_manual_val')) document.getElementById('lock_manual_val').checked = !!ipo.manualValuation;
    if (document.getElementById('lock_manual_sub')) document.getElementById('lock_manual_sub').checked = !!ipo.manualSub;
    if (document.getElementById('lock_manual_listing')) document.getElementById('lock_manual_listing').checked = !!ipo.manualListingInfo;
    if (document.getElementById('lock_manual_contact')) document.getElementById('lock_manual_contact').checked = !!ipo.manualCompanyContact;
    if (document.getElementById('lock_manual_all')) document.getElementById('lock_manual_all').checked = !!ipo.manualLockAll;

    const drawerTitle = document.getElementById('drawerTitle');
    if (drawerTitle) drawerTitle.innerText = `✏️ Edit IPO Profile: ${ipo.id}`;
    updateAdminSaveButtonLabel();
    toggleDrawer(true);
}

// ડીલીટ કરવા માટે
async function deleteIpo(id) {
    if (confirm(`Are you sure you want to delete IPO: ${id}?`)) {
        try {
            let dbData = await fetchAdminDataFromCloud({ strictCloud: true });
            delete dbData[id];
            
            await saveAdminDataToCloud(dbData, {
                upsertMeta: { action: 'delete', ipoId: id }
            });

            await loadAdminDashboard();
            alert(`✓ IPO ${id} deleted successfully from cloud.`);
        } catch (err) {
            alert(`❌ IPO ડીલીટ કરવામાં ક્ષતિ આવી:\n${err.message}`);
        }
    }
}

// તારીખ રીડેબલ ફોર્મેટ કરવા માટે
function formatDateReadable(dateStr) {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr);
    if (isNaN(d)) return dateStr;
    const options = { day: '2-digit', month: 'short', year: 'numeric' };
    return d.toLocaleDateString('en-GB', options);
}

// નવો રજિસ્ટ્રાર ઉમેરવાનું બોક્સ ખોલવા/બંધ કરવા માટે
function toggleNewRegistrarBox() {
    const box = document.getElementById('newRegistrarBox');
    if (box) {
        box.style.display = box.style.display === 'none' ? 'block' : 'none';
    }
}

// પેજ લોડ થાય ત્યારે અને એડિટ ફોર્મ ખૂલે ત્યારે ડ્રોપડાઉન અપડેટ કરવા માટેનું ફંક્શન
function cleanRegistrarHost(rawUrl = '') {
    try {
        const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
        return u.hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
        return '';
    }
}

function detectCanonicalRegistrarId(text = '') {
    const combined = String(text || '').toUpperCase();
    if (!combined.trim()) return '';
    if (combined.includes('BIGSHARE')) return 'BIGSHARE';
    if (combined.includes('MPMS.MUFG') || combined.includes('MUFG')) return 'MUFG';
    if (combined.includes('LINKINTIME') || combined.includes('LINK-INTIME') || combined.includes('LINK INTIME')) return 'LINKINTIME';
    if (combined.includes('KFIN') || combined.includes('KOSMIC') || combined.includes('KPRISM') || combined.includes('KARVY')) return 'KFIN';
    if (combined.includes('MAASHITLA')) return 'MAASHITLA';
    if (combined.includes('SKYLINERTA') || combined.includes('SKYLINE')) return 'SKYLINE';
    if (combined.includes('PURVA')) return 'PURVA';
    if (combined.includes('CAMEO')) return 'CAMEO';
    if (combined.includes('SATELLITE')) return 'SATELLITE';
    if (combined.includes('ABHIPRA')) return 'ABHIPRA';
    if (combined.includes('ACCURATE')) return 'ACCURATE';
    if (combined.includes('BEETAL')) return 'BEETALFC';
    if (combined.includes('ALANKIT')) return 'ALANKIT';
    if (/\bANKIT\b/.test(combined) || combined.includes('ANKITONLINE')) return 'ANKIT';
    if (combined.includes('INTEGRATED')) return 'INTEGRATED';
    if (combined.includes('MUDRA')) return 'MUDRA';
    if (combined.includes('MASSERV') || /\bMAS\b/.test(combined)) return 'MAS';
    if (combined.includes('NSEINDIA') || /\bNSE\b/.test(combined)) return 'NSE';
    if (combined.includes('BSEINDIA') || /\bBSE\b/.test(combined)) return 'BSE';
    return '';
}

function findRegistrarOptionMatch(registrarUrl = '', regName = '', regWeb = '', registrarsList = getSavedRegistrars()) {
    if (!Array.isArray(registrarsList) || registrarsList.length === 0) return null;

    const normUrl = (registrarUrl || '').trim().replace(/\/+$/, '').toLowerCase();
    if (normUrl) {
        const exact = registrarsList.find(r => (r.url || '').trim().replace(/\/+$/, '').toLowerCase() === normUrl);
        if (exact) return exact;
    }

    const canonicalId = detectCanonicalRegistrarId(`${regName || ''} ${registrarUrl || ''} ${regWeb || ''}`);
    if (canonicalId) {
        const byId = registrarsList.find(r => (r.id || '').toUpperCase() === canonicalId);
        if (byId) return byId;
        const byKeyword = registrarsList.find(r => detectCanonicalRegistrarId(`${r.id || ''} ${r.name || ''} ${r.website || ''} ${r.url || ''}`) === canonicalId);
        if (byKeyword) return byKeyword;
        // Fallback between MUFG & LINKINTIME if only one exists in saved list
        if (canonicalId === 'LINKINTIME' || canonicalId === 'MUFG') {
            const partnerId = canonicalId === 'LINKINTIME' ? 'MUFG' : 'LINKINTIME';
            const partner = registrarsList.find(r => (r.id || '').toUpperCase() === partnerId || detectCanonicalRegistrarId(`${r.name || ''} ${r.website || ''} ${r.url || ''}`) === partnerId);
            if (partner) return partner;
        }
    }

    const host = cleanRegistrarHost(registrarUrl || regWeb);
    if (host) {
        const byHost = registrarsList.find(r => {
            const rHost = cleanRegistrarHost(r.url || r.website);
            return rHost && (host === rHost || host.endsWith('.' + rHost) || rHost.endsWith('.' + host));
        });
        if (byHost) return byHost;
    }

    return null;
}

function syncRegistrarDropdownSelection(registrarUrl = '', regName = '', regWeb = '') {
    const selectEl = document.getElementById('adm_registrarSelect');
    const linkInput = document.getElementById('adm_allotmentLink');
    if (!selectEl) return;

    if (selectEl.options.length <= 1) {
        loadRegistrarDropdown();
    }

    const registrars = getSavedRegistrars();
    const matched = findRegistrarOptionMatch(registrarUrl, regName, regWeb, registrars);
    if (matched && matched.url) {
        const targetVal = matched.url;
        const hasOption = Array.from(selectEl.options).some(opt => opt.value === targetVal);
        if (!hasOption) {
            loadRegistrarDropdown();
        }
        selectEl.value = targetVal;
        if (linkInput && !linkInput.value.trim()) {
            linkInput.value = targetVal;
        }
    } else {
        selectEl.value = '';
    }
}

function loadRegistrarDropdown() {
    const selectEl = document.getElementById('adm_registrarSelect');
    if (!selectEl) return;

    let registrars = getSavedRegistrars();
    selectEl.innerHTML = '<option value="">-- Select Registrar --</option>';
    registrars.forEach(reg => {
        const option = document.createElement('option');
        option.value = reg.url;
        option.textContent = reg.name;
        selectEl.appendChild(option);
    });
}

// જ્યારે ડ્રોપડાઉનમાંથી કોઈ રજિસ્ટ્રાર સિલેક્ટ કરીએ ત્યારે તેની URL ઓટોમેટિક ઇનપુટમાં આવી જાય
function setRegistrarLink(url) {
    const linkInput = document.getElementById('adm_allotmentLink');
    if (linkInput && url) {
        linkInput.value = url;
    }
}

// નવો રજિસ્ટ્રાર ડ્રોપડાઉનમાં એડ કરવા માટે
function addNewRegistrarOption() {
    const nameInput = document.getElementById('newRegName');
    const urlInput = document.getElementById('newRegUrl');

    const name = nameInput.value.trim();
    const url = urlInput.value.trim();

    if (!name || !url) {
        alert('કૃપા કરીને રજિસ્ટ્રારનું નામ અને યુઆરએલ બંને દાખલ કરો.');
        return;
    }

    let registrars = getSavedRegistrars();
    registrars.push({ name: name, url: url });
    localStorage.setItem('live_ipo_registrars', JSON.stringify(registrars));

    loadRegistrarDropdown();
    document.getElementById('adm_registrarSelect').value = url;

    nameInput.value = '';
    urlInput.value = '';
    toggleNewRegistrarBox();

    alert(`✓ નવો રજિસ્ટ્રાર "${name}" સફળતાપૂર્વક ઉમેરાઈ ગયો છે!`);
}

// રજિસ્ટ્રાર અને ડેશબોર્ડ વ્યુ સ્વિચ કરવા માટે
async function switchAdminView(viewName, event) {
    if (event) event.preventDefault();
    
    const masterRecordSec = document.getElementById('masterRecordSection');
    const registrarsSec = document.getElementById('registrarsSection');
    const securitySec = document.getElementById('securitySection');
    const legalSec = document.getElementById('legalSection');
    const statsGrid = document.querySelector('.stats-grid');
    const formDrawer = document.getElementById('ipoFormDrawer');
    
    document.querySelectorAll('.admin-menu a').forEach(a => a.classList.remove('active'));
    if (event && event.currentTarget) event.currentTarget.classList.add('active');

    if (formDrawer) formDrawer.style.display = 'none';

    if (viewName === 'registrars') {
        if (masterRecordSec) masterRecordSec.style.display = 'none';
        if (securitySec) securitySec.style.display = 'none';
        if (legalSec) legalSec.style.display = 'none';
        if (statsGrid) statsGrid.style.display = 'none';
        if (registrarsSec) {
            registrarsSec.style.display = 'block';
            loadRegistrarsTable();
        }
    } else if (viewName === 'security') {
        if (masterRecordSec) masterRecordSec.style.display = 'none';
        if (registrarsSec) registrarsSec.style.display = 'none';
        if (legalSec) legalSec.style.display = 'none';
        if (statsGrid) statsGrid.style.display = 'none';
        if (securitySec) {
            securitySec.style.display = 'block';
            await loadSecurityPanel();
        }
    } else if (viewName === 'legal') {
        if (masterRecordSec) masterRecordSec.style.display = 'none';
        if (registrarsSec) registrarsSec.style.display = 'none';
        if (securitySec) securitySec.style.display = 'none';
        if (statsGrid) statsGrid.style.display = 'none';
        if (legalSec) {
            legalSec.style.display = 'block';
            await loadAdminLegalPanel();
        }
    } else {
        // Default: Dashboard
        if (registrarsSec) registrarsSec.style.display = 'none';
        if (securitySec) securitySec.style.display = 'none';
        if (legalSec) legalSec.style.display = 'none';
        if (statsGrid) statsGrid.style.display = 'grid';
        if (masterRecordSec) masterRecordSec.style.display = 'block';
        await loadAdminDashboard();
    }
}

// ==========================================================
// LEGAL PAGES ADMIN EDITOR (Terms, Privacy Policy, Disclaimer)
// ==========================================================
let adminLegalState = {
    activeTab: 'terms',
    previewOn: false,
    version: '1.0',
    effectiveDate: 'December 31, 2026',
    entityName: 'Live IPO (liveipo.in)',
    officialEmail: 'support@liveipo.in',
    jurisdiction: 'Ahmedabad, Gujarat, India',
    grievanceDays: 30,
    termsHtml: '',
    privacyHtml: '',
    disclaimerHtml: ''
};

function getLegalFieldKeyForTab(tab) {
    return tab === 'privacy' ? 'privacyHtml' : (tab === 'disclaimer' ? 'disclaimerHtml' : 'termsHtml');
}

function syncLegalEditorTextareaToState() {
    const ed = document.getElementById('legalAdmEditor');
    if (!ed) return;
    adminLegalState[getLegalFieldKeyForTab(adminLegalState.activeTab)] = ed.value;
}

window.switchLegalEditorTab = function(tab) {
    syncLegalEditorTextareaToState();
    adminLegalState.activeTab = (tab === 'privacy' || tab === 'disclaimer') ? tab : 'terms';
    const tabBtns = {
        terms: document.getElementById('legalTabTerms'),
        privacy: document.getElementById('legalTabPrivacy'),
        disclaimer: document.getElementById('legalTabDisclaimer')
    };
    Object.entries(tabBtns).forEach(([k, btn]) => {
        if (!btn) return;
        const active = k === adminLegalState.activeTab;
        btn.style.background = active ? '#0284c7' : '#f1f5f9';
        btn.style.color = active ? '#ffffff' : '#334155';
        btn.style.border = active ? 'none' : '1px solid #cbd5e1';
    });
    const ed = document.getElementById('legalAdmEditor');
    const prev = document.getElementById('legalAdmPreview');
    const content = adminLegalState[getLegalFieldKeyForTab(adminLegalState.activeTab)] || '';
    if (ed) ed.value = content;
    if (prev && adminLegalState.previewOn) {
        prev.innerHTML = typeof sanitizeLegalHtml === 'function' ? sanitizeLegalHtml(content) : content;
    }
};

window.toggleLegalEditorPreview = function() {
    syncLegalEditorTextareaToState();
    adminLegalState.previewOn = !adminLegalState.previewOn;
    const ed = document.getElementById('legalAdmEditor');
    const prev = document.getElementById('legalAdmPreview');
    const btn = document.getElementById('legalPreviewToggleBtn');
    const content = adminLegalState[getLegalFieldKeyForTab(adminLegalState.activeTab)] || '';
    if (adminLegalState.previewOn) {
        if (ed) ed.style.display = 'none';
        if (prev) {
            prev.innerHTML = typeof sanitizeLegalHtml === 'function' ? sanitizeLegalHtml(content) : content;
            prev.style.display = 'block';
        }
        if (btn) btn.textContent = '✏️ Edit HTML';
    } else {
        if (prev) prev.style.display = 'none';
        if (ed) ed.style.display = 'block';
        if (btn) btn.textContent = '👁️ Show Preview';
    }
};

function applyLegalStateToInputs() {
    const vBadge = document.getElementById('legalAdmVersionBadge');
    if (vBadge) vBadge.textContent = `v${adminLegalState.version || '1.0'}`;
    if (document.getElementById('legalAdmEntity')) document.getElementById('legalAdmEntity').value = adminLegalState.entityName || 'Live IPO (liveipo.in)';
    if (document.getElementById('legalAdmEmail')) document.getElementById('legalAdmEmail').value = adminLegalState.officialEmail || 'support@liveipo.in';
    if (document.getElementById('legalAdmJurisdiction')) document.getElementById('legalAdmJurisdiction').value = adminLegalState.jurisdiction || 'Ahmedabad, Gujarat, India';
    if (document.getElementById('legalAdmDays')) document.getElementById('legalAdmDays').value = adminLegalState.grievanceDays || 30;
    if (document.getElementById('legalAdmEffective')) document.getElementById('legalAdmEffective').value = adminLegalState.effectiveDate || 'December 31, 2026';
    const ed = document.getElementById('legalAdmEditor');
    if (ed) ed.value = adminLegalState[getLegalFieldKeyForTab(adminLegalState.activeTab)] || '';
    const prev = document.getElementById('legalAdmPreview');
    if (prev && adminLegalState.previewOn) {
        const c = ed ? ed.value : '';
        prev.innerHTML = typeof sanitizeLegalHtml === 'function' ? sanitizeLegalHtml(c) : c;
    }
}

window.loadAdminLegalPanel = async function() {
    const msgEl = document.getElementById('legalAdmMsg');
    if (msgEl) { msgEl.style.color = '#64748b'; msgEl.textContent = 'Loading legal documents...'; }
    let loaded = null;
    try {
        const wRes = await fetchWithTimeout(`${SYNC_WORKER_URL}/legal-pages?t=${Date.now()}`, { cache: 'no-store' }, 6000);
        if (wRes && wRes.ok) {
            const wJson = await wRes.json().catch(() => null);
            if (wJson && wJson.ok && wJson.legal) loaded = wJson.legal;
        }
    } catch (_) {}
    if (!loaded) {
        try {
            const lRes = await fetchWithTimeout(`./legal-data.json?t=${Date.now()}`, { cache: 'no-store' }, 5000);
            if (lRes && lRes.ok) loaded = await lRes.json().catch(() => null);
        } catch (_) {}
    }
    if (loaded && typeof loaded === 'object') {
        adminLegalState = {
            ...adminLegalState,
            ...loaded,
            activeTab: adminLegalState.activeTab,
            previewOn: adminLegalState.previewOn
        };
        applyLegalStateToInputs();
        if (msgEl) { msgEl.style.color = '#166534'; msgEl.textContent = loaded.updatedAt ? `Last saved: ${new Date(loaded.updatedAt).toLocaleString()}` : 'Loaded default legal template'; }
    } else if (msgEl) {
        msgEl.style.color = '#b91c1c';
        msgEl.textContent = 'Could not load legal-data.json';
    }
};

window.resetLegalEditorDefaults = async function() {
    if (!confirm('Load default Terms, Privacy Policy & Disclaimer from legal-data.json into the editor? (Click Save to publish.)')) return;
    try {
        const lRes = await fetchWithTimeout(`./legal-data.json?t=${Date.now()}`, { cache: 'no-store' }, 5000);
        if (!lRes.ok) throw new Error('HTTP ' + lRes.status);
        const def = await lRes.json();
        adminLegalState = {
            ...adminLegalState,
            ...def,
            activeTab: adminLegalState.activeTab,
            previewOn: adminLegalState.previewOn
        };
        applyLegalStateToInputs();
        const msgEl = document.getElementById('legalAdmMsg');
        if (msgEl) { msgEl.style.color = '#92400e'; msgEl.textContent = 'Defaults loaded — click Save to publish.'; }
    } catch (err) {
        alert('Failed to load defaults: ' + err.message);
    }
};

window.saveAdminLegalPages = async function() {
    syncLegalEditorTextareaToState();
    const saveBtn = document.getElementById('legalAdmSaveBtn');
    const msgEl = document.getElementById('legalAdmMsg');
    const payload = {
        version: adminLegalState.version || '1.0',
        bumpVersion: Boolean(document.getElementById('legalAdmBumpVer')?.checked),
        entityName: (document.getElementById('legalAdmEntity')?.value || '').trim() || 'Live IPO (liveipo.in)',
        officialEmail: (document.getElementById('legalAdmEmail')?.value || '').trim() || 'support@liveipo.in',
        jurisdiction: (document.getElementById('legalAdmJurisdiction')?.value || '').trim() || 'Ahmedabad, Gujarat, India',
        grievanceDays: parseInt(document.getElementById('legalAdmDays')?.value, 10) || 30,
        effectiveDate: (document.getElementById('legalAdmEffective')?.value || '').trim() || 'December 31, 2026',
        termsHtml: adminLegalState.termsHtml,
        privacyHtml: adminLegalState.privacyHtml,
        disclaimerHtml: adminLegalState.disclaimerHtml
    };
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving...'; }
    if (msgEl) { msgEl.style.color = '#64748b'; msgEl.textContent = 'Publishing to Cloudflare KV...'; }
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-legal/save`, {
            method: 'POST',
            headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        }, 9000);
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok || !json.legal) {
            throw new Error(json.error || `HTTP ${res.status}`);
        }
        adminLegalState = {
            ...adminLegalState,
            ...json.legal,
            activeTab: adminLegalState.activeTab,
            previewOn: adminLegalState.previewOn
        };
        if (document.getElementById('legalAdmBumpVer')) document.getElementById('legalAdmBumpVer').checked = false;
        applyLegalStateToInputs();
        try { sessionStorage.removeItem('live_ipo_legal_cfg_v1'); } catch (_) {}
        if (msgEl) {
            msgEl.style.color = '#166534';
            msgEl.textContent = `✓ Saved & live (v${adminLegalState.version})!`;
        }
    } catch (err) {
        if (msgEl) { msgEl.style.color = '#b91c1c'; msgEl.textContent = `❌ Save failed: ${err.message}`; }
    } finally {
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 Save & Publish Legal Pages'; }
    }
};

// રજિસ્ટ્રાર ટેબલ લોડ કરવા માટે
function loadRegistrarsTable() {
    const tbody = document.getElementById('registrarsTableBody');
    if (!tbody) return;

    let registrars = getSavedRegistrars();
    tbody.innerHTML = '';

    registrars.forEach((reg, index) => {
        tbody.innerHTML += `
            <tr>
                <td><strong>${reg.name}</strong></td>
                <td>${reg.website ? `<a href="https://${reg.website.replace(/^https?:\/\//, '')}" target="_blank" style="color: #0284c7; text-decoration: none;">${reg.website}</a>` : '-'}</td>
                <td>${reg.mobile || '-'}</td>
                <td>${reg.email ? `<a href="mailto:${reg.email}" style="color: #0284c7; text-decoration: none;">${reg.email}</a>` : '-'}</td>
                <td>${reg.url ? `<a href="${reg.url}" target="_blank" style="color: #0284c7; text-decoration: underline;">${reg.url}</a>` : '-'}</td>
                <td style="text-align: center;">
                    <button type="button" onclick="editRegistrar(${index})" class="btn-action-edit">✏️ Edit</button>
                    <button type="button" onclick="deleteRegistrar(${index})" class="btn-action-del">🗑️ Delete</button>
                </td>
            </tr>
        `;
    });
}

// રજિસ્ટ્રાર એડિટ કરવા માટે મોડલ ફોર્મ ઓપન કરવા માટે
function editRegistrar(index) {
    let registrars = getSavedRegistrars();
    const reg = registrars[index];
    if (!reg) return;

    document.getElementById('editRegIndex').value = index;
    document.getElementById('editRegName').value = reg.name || '';
    document.getElementById('editRegWeb').value = reg.website || '';
    document.getElementById('editRegMobile').value = reg.mobile || '';
    document.getElementById('editRegEmail').value = reg.email || '';
    document.getElementById('editRegUrl').value = reg.url || '';

    const modal = document.getElementById('registrarEditModal');
    if (modal) {
        modal.style.display = 'flex';
    }
}

// એડિટ ફોર્મ બંધ કરવા માટે
function closeRegistrarModal() {
    const modal = document.getElementById('registrarEditModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// એડિટ કરેલા રજિસ્ટ્રારના ફેરફારો સેવ કરવા માટે
function saveUpdatedRegistrar() {
    const index = document.getElementById('editRegIndex').value;
    const name = document.getElementById('editRegName').value.trim();
    const website = document.getElementById('editRegWeb').value.trim();
    const mobile = document.getElementById('editRegMobile').value.trim();
    const email = document.getElementById('editRegEmail').value.trim();
    const url = document.getElementById('editRegUrl').value.trim();

    if (!name || !url) {
        alert('રજિસ્ટ્રારનું નામ અને એલોટમેન્ટ URL ખાલી ન હોઈ શકે.');
        return;
    }

    let registrars = getSavedRegistrars();
    registrars[index] = { 
        name: name, 
        website: website, 
        mobile: mobile, 
        email: email, 
        url: url 
    };

    localStorage.setItem('live_ipo_registrars', JSON.stringify(registrars));
    
    loadRegistrarsTable();
    loadRegistrarDropdown();
    closeRegistrarModal();
    
    alert("✓ રજિસ્ટ્રાર સફળતાપૂર્વક અપડેટ થઈ ગયો છે!");
}

// રજિસ્ટ્રાર ડિલીટ કરવા માટે
function deleteRegistrar(index) {
    let registrars = getSavedRegistrars();
    if (confirm("શું તમે ખરેખર આ રજિસ્ટ્રારને ડિલીટ કરવા માંગો છો?")) {
        registrars.splice(index, 1);
        localStorage.setItem('live_ipo_registrars', JSON.stringify(registrars));
        loadRegistrarsTable();
        loadRegistrarDropdown();
        alert("✓ રજિસ્ટ્રાર ડિલીટ થઈ ગયો છે.");
    }
}

// ડિફોલ્ટ રજિસ્ટ્રાર ડેટા (માન્યતા પ્રાપ્ત રજિસ્ટ્રાર કંપનીઓ અને એક્સચેન્જ)
const defaultMasterRegistrars = [
    { id: "ABHIPRA", name: "Abhipra Capital Limited", website: "abhipra.com", url: "https://www.abhipra.com/ipo-status" },
    { id: "ACCURATE", name: "Accurate Securities & Registry Private Limited", website: "accuratesecurities.com", url: "https://www.accuratesecurities.com/ipo-details.php" },
    { id: "ALANKIT", name: "Alankit Assignments Ltd", website: "alankit.com", url: "https://ipo.alankit.com/" },
    { id: "ANKIT", name: "Ankit Consultancy Pvt.Ltd", website: "ankitonline.com", url: "https://www.ankitonline.com/PublicIssue/FrmPublicIssue.aspx" },
    { id: "BEETALFC", name: "Beetal Financial & Computer Services (P) Limited", website: "beetal.in", url: "https://beetal.in/investor-services/#IPO_Allotment_Status" },
    { id: "BIGSHARE", name: "Bigshare Services Private Limited", website: "bigshareonline.com", url: "https://ipo.bigshareonline.com/IPO_Status.html" },
    { id: "BSE", name: "BSE India IPO Status Portal", website: "bseindia.com", url: "https://www.bseindia.com/investors/appli_check" },
    { id: "CAMEO", name: "Cameo Corporate Services Limited", website: "cameoindia.com", url: "https://ipostatus1.cameoindia.com/" },
    { id: "INTEGRATED", name: "Integrated Registry Management Services (P) Limited", website: "integratedregistry.in", url: "https://www.integratedregistry.in/IRMS_V2/IPOListing.aspx" },
    { id: "KFIN", name: "Kfin Technologies Private Limited", website: "kfintech.com", url: "https://ipostatus.kfintech.com/" },
    { id: "LINKINTIME", name: "Link-Intime India Private Ltd", website: "linkintime.co.in", url: "https://linkintime.co.in/Initial_Offer/public-issues.html" },
    { id: "MAASHITLA", name: "Maashitla Securities Private Limited", website: "maashitla.com", url: "https://maashitla.com/allotment-status/public-issues" },
    { id: "MAS", name: "Mas Services Limited", website: "masserv.com", url: "https://www.masserv.com/opt.asp" },
    { id: "MUDRA", name: "Mudra RTA Ventures Private Limited", website: "mudrarta.com", url: "https://mudrarta.com/ipo.php" },
    { id: "MUFG", name: "MUFG Intime India Private Limited", website: "in.mpms.mufg.com", url: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html" },
    { id: "NSE", name: "NSE India IPO Bid Verification", website: "nseindia.in", url: "https://www.nseindia.in/invest/check-trades-bids-verify-ipo-bids" },
    { id: "PURVA", name: "Purva Sharegistry (India) Private Limited", website: "purvashare.com", url: "https://www.purvashare.com/investor-service/ipo-query" },
    { id: "SATELLITE", name: "Satellite Corporate Services Private Limited", website: "satellitecorporate.com", url: "https://www.satellitecorporate.com/ipo-query.php" },
    { id: "SKYLINE", name: "Skyline Financial Services Private Limited", website: "skylinerta.com", url: "https://www.skylinerta.com/ipo.php" }
];

function getSavedRegistrars() {
    let regs = JSON.parse(localStorage.getItem('live_ipo_registrars'));
    if (!regs || regs.length === 0 || regs.length < 5) {
        regs = defaultMasterRegistrars;
        localStorage.setItem('live_ipo_registrars', JSON.stringify(regs));
    }
    return regs;
}

// મેનેજર સેક્શનમાંથી નવો રજિસ્ટ્રાર સેવ કરવા માટે
function addNewRegistrarFromManager() {
    const name = document.getElementById('manageNewRegName').value.trim();
    const website = document.getElementById('manageNewRegWeb').value.trim();
    const mobile = document.getElementById('manageNewRegMobile').value.trim();
    const email = document.getElementById('manageNewRegEmail').value.trim();
    const url = document.getElementById('manageNewRegUrl').value.trim();

    if (!name || !url) {
        alert('કૃપા કરીને રજિસ્ટ્રારનું નામ અને એલોટમેન્ટ URL અવશ્ય દાખલ કરો.');
        return;
    }

    let registrars = getSavedRegistrars();
    registrars.push({ 
        name: name, 
        website: website, 
        mobile: mobile, 
        email: email, 
        url: url 
    });
    
    localStorage.setItem('live_ipo_registrars', JSON.stringify(registrars));

    document.getElementById('manageNewRegName').value = '';
    document.getElementById('manageNewRegWeb').value = '';
    document.getElementById('manageNewRegMobile').value = '';
    document.getElementById('manageNewRegEmail').value = '';
    document.getElementById('manageNewRegUrl').value = '';

    loadRegistrarsTable();
    loadRegistrarDropdown();
    alert(`✓ રજિસ્ટ્રાર "${name}" સફળતાપૂર્વક સેવ થઈ ગયો છે!`);
}

// ==========================================
// AUTO LOTS & INVESTMENT CALCULATION
// ==========================================
function updateLotCalculations() {
    const cutOff = parseFloat(document.getElementById('adm_cutOff')?.value) || 
                   parseFloat(document.getElementById('adm_priceEnd')?.value) || 0;
    const lotSize = parseInt(document.getElementById('adm_lotRaw')?.value) || 0;

    const lotRetail = parseInt(document.getElementById('lot_retail')?.value) || 1;
    const lotShni = parseInt(document.getElementById('lot_shni')?.value) || 14;
    const lotBhni = parseInt(document.getElementById('lot_bhni')?.value) || 68;

    const sharesRetail = lotRetail * lotSize;
    const amtRetail = sharesRetail * cutOff;
    const sharesShni = lotShni * lotSize;
    const amtShni = sharesShni * cutOff;
    const sharesBhni = lotBhni * lotSize;
    const amtBhni = sharesBhni * cutOff;

    const elSharesRetail = document.getElementById('preview_shares_retail');
    const elAmtRetail = document.getElementById('preview_amt_retail');
    const elSharesShni = document.getElementById('preview_shares_shni');
    const elAmtShni = document.getElementById('preview_amt_shni');
    const elSharesBhni = document.getElementById('preview_shares_bhni');
    const elAmtBhni = document.getElementById('preview_amt_bhni');

    if (elSharesRetail) elSharesRetail.innerText = sharesRetail > 0 ? sharesRetail.toLocaleString('en-IN') : '-';
    if (elAmtRetail) elAmtRetail.innerText = amtRetail > 0 ? `₹${amtRetail.toLocaleString('en-IN')}` : '-';
    if (elSharesShni) elSharesShni.innerText = sharesShni > 0 ? sharesShni.toLocaleString('en-IN') : '-';
    if (elAmtShni) elAmtShni.innerText = amtShni > 0 ? `₹${amtShni.toLocaleString('en-IN')}` : '-';
    if (elSharesBhni) elSharesBhni.innerText = sharesBhni > 0 ? sharesBhni.toLocaleString('en-IN') : '-';
    if (elAmtBhni) elAmtBhni.innerText = amtBhni > 0 ? `₹${amtBhni.toLocaleString('en-IN')}` : '-';
}

// ==========================================
// ADMIN LOGOUT FUNCTION
// ==========================================
function adminLogout(event) {
    if (event) event.preventDefault();
    if (confirm("શું તમે ખરેખર એડમિન પેનલમાંથી Logout કરવા માંગો છો?")) {
        try {
            sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
            localStorage.removeItem('live_ipo_admin_logged');
        } catch (_) {}
        window.location.replace('login.html');
    }
}

// ==========================================
// SECURITY & ADMIN USERS MANAGEMENT
// ==========================================
function escAdminHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function setSecMsg(id, msg, isError = false) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.color = isError ? '#dc2626' : '#166534';
    el.innerText = msg || '';
}

async function loadSecurityPanel() {
    const sess = getStoredAdminSession();
    const user = currentAdminUser || (sess && sess.user) || {};
    const curUserEl = document.getElementById('secCurrentUser');
    const roleBadge = document.getElementById('secRoleBadge');
    const expEl = document.getElementById('secSessionExpiry');
    const bootWarn = document.getElementById('secBootstrapWarn');
    const mgmtWrap = document.getElementById('secUsersMgmtWrap');
    const nonOwnerNote = document.getElementById('secNonOwnerNote');

    if (curUserEl) curUserEl.innerText = `${user.displayName || user.username || '-'} (@${user.username || '-'})`;
    if (roleBadge) {
        const isOwner = user.role === 'owner';
        roleBadge.innerText = isOwner ? '👑 Owner' : '🛡️ Admin';
        roleBadge.style.background = isOwner ? '#fef3c7' : '#e0f2fe';
        roleBadge.style.color = isOwner ? '#92400e' : '#0369a1';
        roleBadge.style.borderColor = isOwner ? '#fde68a' : '#bae6fd';
    }
    if (expEl && sess && sess.expiresAt) {
        expEl.innerText = new Date(Number(sess.expiresAt)).toLocaleString('en-IN');
    }
    if (bootWarn) bootWarn.style.display = user.bootstrapPassword ? 'block' : 'none';

    const isOwner = user.role === 'owner';
    if (mgmtWrap) mgmtWrap.style.display = isOwner ? 'block' : 'none';
    if (nonOwnerNote) nonOwnerNote.style.display = isOwner ? 'none' : 'block';

    if (!isOwner) return;

    const tbody = document.getElementById('adminUsersTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:14px;">Loading admin users...</td></tr>';

    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-users?_t=${Date.now()}`, {
            headers: getAdminAuthHeaders(),
            cache: 'no-store'
        }, 8000);
        if (res.status === 401) {
            clearAdminSessionAndRedirect(true);
            return;
        }
        const data = await res.json();
        if (!res.ok || !data.ok) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#dc2626;padding:14px;">${escAdminHtml(data.error || 'Failed to load users')}</td></tr>`;
            return;
        }
        if (data.currentUser) {
            currentAdminUser = data.currentUser;
            if (bootWarn) bootWarn.style.display = data.currentUser.bootstrapPassword ? 'block' : 'none';
        }
        const list = Array.isArray(data.users) ? data.users : [];
        if (tbody) {
            tbody.innerHTML = list.map(u => {
                const isSelf = u.username === user.username;
                const updatedTxt = u.updatedAt ? new Date(u.updatedAt).toLocaleString('en-IN') : '-';
                const roleChip = u.role === 'owner'
                    ? '<span style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">Owner</span>'
                    : '<span style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">Admin</span>';
                const uSafe = escAdminHtml(u.username);
                const actions = isSelf
                    ? '<span style="font-size:11.5px;color:#64748b;font-weight:600;">Current Session</span>'
                    : `<button type="button" onclick="openResetPassModal('${uSafe}')" style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:4px 9px;border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;margin-right:6px;">🔑 Reset Pass</button>`
                      + `<button type="button" onclick="handleDeleteAdminUser('${uSafe}')" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:4px 9px;border-radius:5px;font-size:11.5px;font-weight:700;cursor:pointer;">🗑️ Delete</button>`;
                return `
                    <tr>
                        <td><strong>${uSafe}</strong></td>
                        <td>${escAdminHtml(u.displayName || u.username)}</td>
                        <td>${roleChip}</td>
                        <td style="font-size:12px;color:#475569;">${escAdminHtml(updatedTxt)}</td>
                        <td style="text-align:center;white-space:nowrap;">${actions}</td>
                    </tr>`;
            }).join('');
        }
    } catch (err) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#dc2626;padding:14px;">Error: ${escAdminHtml(err.message)}</td></tr>`;
    }
}

window.handleAdminChangeOwnPassword = async function(e) {
    e.preventDefault();
    const curEl = document.getElementById('secCurPass');
    const newEl = document.getElementById('secNewPass');
    const cnfEl = document.getElementById('secConfirmPass');
    const btn = document.getElementById('secPassSubmitBtn');
    setSecMsg('secPassMsg', '');

    const currentPassword = curEl.value;
    const newPassword = newEl.value;
    const confirmPassword = cnfEl.value;
    if (newPassword.length < 8) return setSecMsg('secPassMsg', '❌ નવો પાસવર્ડ ઓછામાં ઓછા 8 અક્ષરોનો રાખો.', true);
    if (newPassword !== confirmPassword) return setSecMsg('secPassMsg', '❌ બંને નવા પાસવર્ડ સરખા નથી!', true);

    btn.disabled = true;
    btn.innerText = 'Updating...';
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-users/change-password`, {
            method: 'POST',
            headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ currentPassword, newPassword })
        }, 10000);
        const data = await res.json();
        if (res.status === 401 && /session|expired|missing/i.test(data.error || '')) {
            clearAdminSessionAndRedirect(true);
            return;
        }
        if (!res.ok || !data.ok) {
            return setSecMsg('secPassMsg', `❌ ${data.error || 'Password update failed'}`, true);
        }
        if (data.token) {
            saveAdminSession(data.token, data.expiresAt, data.user || currentAdminUser);
        }
        curEl.value = '';
        newEl.value = '';
        cnfEl.value = '';
        setSecMsg('secPassMsg', '✅ પાસવર્ડ સફળતાપૂર્વક અપડેટ થઈ ગયો છે! (જૂના બધા સેશન રદ થયા.)', false);
        await loadSecurityPanel();
    } catch (err) {
        setSecMsg('secPassMsg', `❌ Network Error: ${err.message}`, true);
    } finally {
        btn.disabled = false;
        btn.innerText = 'Update Password';
    }
};

window.handleAddAdminUser = async function(e) {
    e.preventDefault();
    const uEl = document.getElementById('secAddUser');
    const dEl = document.getElementById('secAddDisplay');
    const rEl = document.getElementById('secAddRole');
    const pEl = document.getElementById('secAddPass');
    const btn = document.getElementById('secAddSubmitBtn');
    setSecMsg('secAddMsg', '');

    const username = uEl.value.trim().toLowerCase();
    const displayName = dEl.value.trim();
    const role = rEl.value;
    const password = pEl.value;
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
        return setSecMsg('secAddMsg', '❌ Username 3-32 અક્ષરોનું (a-z, 0-9, . _ -) હોવું જોઈએ.', true);
    }
    if (password.length < 8) {
        return setSecMsg('secAddMsg', '❌ Password ઓછામાં ઓછા 8 અક્ષરોનો હોવો જોઈએ.', true);
    }

    btn.disabled = true;
    btn.innerText = 'Adding...';
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-users/add`, {
            method: 'POST',
            headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ username, displayName, role, password })
        }, 10000);
        const data = await res.json();
        if (res.status === 401) {
            clearAdminSessionAndRedirect(true);
            return;
        }
        if (!res.ok || !data.ok) {
            return setSecMsg('secAddMsg', `❌ ${data.error || 'Could not add user'}`, true);
        }
        uEl.value = '';
        dEl.value = '';
        pEl.value = '';
        rEl.value = 'admin';
        setSecMsg('secAddMsg', `✅ નવો એડમિન યુઝર "${username}" સફળતાપૂર્વક ઉમેરાઈ ગયો!`, false);
        await loadSecurityPanel();
    } catch (err) {
        setSecMsg('secAddMsg', `❌ Network Error: ${err.message}`, true);
    } finally {
        btn.disabled = false;
        btn.innerText = 'Add User';
    }
};

window.openResetPassModal = function(username) {
    document.getElementById('resetPassTargetUser').value = username;
    document.getElementById('resetPassTargetLabel').innerText = username;
    document.getElementById('resetPassNewInput').value = '';
    setSecMsg('resetPassMsg', '');
    document.getElementById('adminResetPassModal').style.display = 'flex';
};

window.closeResetPassModal = function() {
    document.getElementById('adminResetPassModal').style.display = 'none';
};

window.submitResetUserPassword = async function() {
    const targetUsername = document.getElementById('resetPassTargetUser').value;
    const newPassword = document.getElementById('resetPassNewInput').value;
    if (newPassword.length < 8) return setSecMsg('resetPassMsg', '❌ ઓછામાં ઓછા 8 અક્ષરોનો પાસવર્ડ નાખો.', true);
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-users/change-password`, {
            method: 'POST',
            headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ targetUsername, newPassword })
        }, 10000);
        const data = await res.json();
        if (!res.ok || !data.ok) {
            return setSecMsg('resetPassMsg', `❌ ${data.error || 'Reset failed'}`, true);
        }
        closeResetPassModal();
        setSecMsg('secAddMsg', `✅ "${targetUsername}" નો પાસવર્ડ રીસેટ થઈ ગયો છે!`, false);
        await loadSecurityPanel();
    } catch (err) {
        setSecMsg('resetPassMsg', `❌ ${err.message}`, true);
    }
};

window.handleDeleteAdminUser = async function(username) {
    if (!confirm(`શું તમે ખરેખર એડમિન યુઝર "${username}" ને હટાવવા માંગો છો?`)) return;
    try {
        const res = await fetchWithTimeout(`${SYNC_WORKER_URL}/admin-users/delete`, {
            method: 'POST',
            headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ username })
        }, 10000);
        const data = await res.json();
        if (!res.ok || !data.ok) {
            return setSecMsg('secAddMsg', `❌ ${data.error || 'Delete failed'}`, true);
        }
        setSecMsg('secAddMsg', `🗑️ એડમિન યુઝર "${username}" હટાવી દેવાયો છે.`, false);
        await loadSecurityPanel();
    } catch (err) {
        setSecMsg('secAddMsg', `❌ ${err.message}`, true);
    }
};

// ==========================================
// CHITTORGARH SCRAPING & CLIENT-SIDE PARSER ENGINE
// ==========================================

function cleanChittorgarhUrl(input) {
    if (!input) return { fullUrl: '', pathKey: '', id: '' };
    let clean = input.trim();
    let fullUrl = '';
    let pathKey = '';

    if (clean.startsWith('http://') || clean.startsWith('https://')) {
        fullUrl = clean;
        try {
            const u = new URL(clean);
            pathKey = u.pathname;
        } catch (e) {
            pathKey = clean;
        }
    } else {
        pathKey = clean.startsWith('/') ? clean : '/' + clean;
        if (!pathKey.startsWith('/ipo/')) pathKey = '/ipo' + pathKey;
        fullUrl = 'https://www.chittorgarh.com' + pathKey;
    }

    if (!fullUrl.endsWith('/')) fullUrl += '/';
    if (!pathKey.endsWith('/')) pathKey += '/';

    const match = fullUrl.match(/\/(\d+)\//);
    const id = match ? match[1] : '';

    return { fullUrl, pathKey, id };
}

const IPO_MONTH_MAP = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

function formatIpoUtcYmd(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function resolveIpoMonthNum(token) {
    if (!token) return null;
    const key = token.trim().slice(0, 3).toLowerCase();
    return IPO_MONTH_MAP[key] || null;
}

function parseIpoDateSingle(str) {
    if (!str) return null;
    let clean = String(str)
        .replace(/(\d)[Tt]\b/g, '$1')
        .replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '')
        .replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, '$1')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean || /^(?:tba|tbe|n\/?a|nil|-+)$/i.test(clean)) return null;

    let m = clean.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (m) return formatIpoUtcYmd(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));

    m = clean.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (m) return formatIpoUtcYmd(parseInt(m[3], 10), parseInt(m[2], 10), parseInt(m[1], 10));

    m = clean.match(/^(\d{1,2})[\s,-]+([A-Za-z]+)[\s,-]+(\d{4})$/);
    if (m) {
        const mon = resolveIpoMonthNum(m[2]);
        if (mon) return formatIpoUtcYmd(parseInt(m[3], 10), mon, parseInt(m[1], 10));
    }

    m = clean.match(/^([A-Za-z]+)[\s,-]+(\d{1,2})[\s,-]+(\d{4})$/);
    if (m) {
        const mon = resolveIpoMonthNum(m[1]);
        if (mon) return formatIpoUtcYmd(parseInt(m[3], 10), mon, parseInt(m[2], 10));
    }

    if (/\b20\d\d\b/.test(clean)) {
        const d = new Date(clean);
        if (!isNaN(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }
    }
    return null;
}

function parseIpoDateRangeStr(str) {
    if (!str) return { openDate: null, closeDate: null };
    const cleanedRange = String(str).replace(/\s+/g, ' ').trim();
    let parts = cleanedRange.split(/\s+to\s+|\s+[-–—]\s+/i);

    if (parts.length !== 2) {
        const compact = cleanedRange.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2}\s+[A-Za-z]+[,\s]+20\d\d)$/);
        if (compact) parts = [compact[1], compact[2]];
    }

    if (parts.length === 2) {
        let part1 = parts[0].replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '').trim();
        let part2 = parts[1].replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '').trim();

        const hasYear1 = /\b20\d\d\b/.test(part1);
        const yearMatch2 = part2.match(/\b(20\d\d)\b/);
        const year2 = yearMatch2 ? parseInt(yearMatch2[1], 10) : new Date().getFullYear();

        const monthMatch1 = part1.match(/\b([A-Za-z]{3,9})\b/);
        const monthMatch2 = part2.match(/\b([A-Za-z]{3,9})\b/);
        const month1 = monthMatch1 && resolveIpoMonthNum(monthMatch1[1]) ? monthMatch1[1] : '';
        const month2 = monthMatch2 && resolveIpoMonthNum(monthMatch2[1]) ? monthMatch2[1] : '';

        if (!month2 && month1) {
            part2 = `${month1} ${part2}`;
        }

        if (/^\d{1,2}(?:st|nd|rd|th)?$/i.test(part1)) {
            if (!month2) return { openDate: null, closeDate: null };
            part1 = `${part1} ${month2} ${year2}`;
        } else if (!hasYear1) {
            part1 = `${part1} ${year2}`;
        }

        let openDate = parseIpoDateSingle(part1);
        const closeDate = parseIpoDateSingle(part2);

        if (!hasYear1 && openDate && closeDate && openDate > closeDate) {
            const shiftedYear = `${year2 - 1}-${openDate.slice(5)}`;
            if (shiftedYear <= closeDate) openDate = shiftedYear;
        }

        return { openDate, closeDate };
    }
    return { openDate: null, closeDate: null };
}

function parseChittorgarhHtml(html, pageUrl) {
    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        // Extract Title / Name
        let name = '';
        const h1 = doc.querySelector('h1');
        if (h1 && h1.textContent) {
            name = h1.textContent.replace(/IPO\s*(Details|Review|Dates|Allotment|GMP|Price).*/i, 'IPO Details').trim();
            if (!name.toLowerCase().includes('ipo')) name += ' IPO Details';
        }
        if (!name && doc.title) {
            name = doc.title.replace(/IPO\s*(Details|Review|Dates|Allotment|GMP|Price).*/i, 'IPO Details').trim();
        }

        // Detect Type (Mainboard vs SME) — finalized after extracting Listing At
        let type = 'Mainboard';
        const pageText = doc.body ? doc.body.textContent || '' : '';

        const dates = {};
        const issue = {};
        let hasExplicitPriceBand = false;
        let saleType = '';

        function normalizeAdminIssueSize(val) {
            if (!val) return null;
            let clean = String(val)
                .replace(/\s+/g, ' ')
                .replace(/([^\s(])\(/g, '$1 (')
                .replace(/\uFFFD/g, '₹')
                .trim();
            if (!clean || clean === '-' || clean === '[.]' || clean.toLowerCase() === 'n/a') return null;
            if (clean.toLowerCase() === 'nil') return 'Nil';
            return clean;
        }

        function applyChittorgarhFact(rawKey, rawVal, rawSub = '') {
            const k = (rawKey || '').toLowerCase().replace(/\s+/g, ' ').trim();
            const v = (rawVal || '').replace(/\s+/g, ' ').trim();
            const sub = (rawSub || '').replace(/\s+/g, ' ').trim();
            if (!k || !v) return;

            if (['ipo date', 'issue date', 'ipo issue date', 'offer date', 'bidding date', 'bidding dates'].includes(k)) {
                const range = parseIpoDateRangeStr(v);
                if (range.openDate && !dates.openDate) dates.openDate = range.openDate;
                if (range.closeDate && !dates.closeDate) dates.closeDate = range.closeDate;
            }

            if (['ipo open', 'ipo open date', 'ipo opens', 'issue open', 'issue open date', 'open date', 'opening date'].includes(k) && !dates.openDate) {
                const parsed = parseIpoDateSingle(v);
                if (parsed) dates.openDate = parsed;
            }

            if (['ipo close', 'ipo close date', 'ipo closes', 'issue close', 'issue close date', 'close date', 'closing date'].includes(k) && !dates.closeDate) {
                const parsed = parseIpoDateSingle(v);
                if (parsed) dates.closeDate = parsed;
            }

            if ((k === 'listing date' || k.includes('listed on') || k === 'listing' || k.startsWith('listing (')) && !dates.listingDate) {
                const parsed = parseIpoDateSingle(v);
                if (parsed) dates.listingDate = parsed;
            }

            if ((k.includes('basis of allotment') || k.includes('allotment date') || k === 'allotment') && !dates.allotmentDate) {
                const parsed = parseIpoDateSingle(v);
                if (parsed) dates.allotmentDate = parsed;
            }

            const isPriceBandKey = (k === 'price band');
            const isIssuePriceKey = (k === 'issue price' || k === 'offer price');
            if ((isPriceBandKey && !hasExplicitPriceBand) || (isIssuePriceKey && !issue.priceBand)) {
                const nums = v.replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
                if (nums && nums.length >= 2) {
                    issue.priceStart = nums[0];
                    issue.priceEnd = nums[nums.length - 1];
                    issue.cutOff = parseFloat(nums[nums.length - 1]);
                    issue.priceBand = `${nums[0]} to ${nums[nums.length - 1]}`;
                    if (isPriceBandKey) hasExplicitPriceBand = true;
                } else if (nums && nums.length === 1) {
                    issue.priceStart = nums[0];
                    issue.priceEnd = nums[0];
                    issue.cutOff = parseFloat(nums[0]);
                    issue.priceBand = nums[0];
                    if (isPriceBandKey) hasExplicitPriceBand = true;
                }
            }

            if ((k.includes('lot size') || k.includes('market lot') || k === 'lot') && !issue.lotRaw) {
                const cleanV = v.replace(/,/g, '').trim();
                const match = cleanV.match(/(\d+)\s*(?:equity\s*)?shares?/i) || cleanV.match(/\b(\d+)\b/);
                if (match) {
                    const parsedLot = parseInt(match[1], 10);
                    if (parsedLot > 0) {
                        issue.lotRaw = parsedLot;
                        issue.lotSize = `${parsedLot} Shares`;
                    }
                }
            }

            if (k === 'face value' && !issue.faceValue) {
                issue.faceValue = v.replace(/\uFFFD/g, '₹').trim();
            }

            if (k.includes('employee discount') && !issue.empDiscount) {
                issue.empDiscount = v.replace(/\uFFFD/g, '₹').trim();
            }

            if (k === 'sale type' && !saleType) {
                saleType = v.toLowerCase();
            }

            if ((k.includes('total issue size') || k === 'issue size') && !issue.totalSize) {
                const subSharesMatch = sub.match(/([\d,]+\s*shares?)/i);
                const combinedVal = (subSharesMatch && /[₹]|Cr/i.test(v) && !/shares?/i.test(v))
                    ? `${subSharesMatch[1].replace(/\s+/g, ' ').trim()} (agg. up to ${v})`
                    : v;
                const amt = normalizeAdminIssueSize(combinedVal);
                if (amt) issue.totalSize = amt;
            }

            if (k.includes('fresh issue') && !issue.freshIssue) {
                const amt = normalizeAdminIssueSize(v);
                if (amt) issue.freshIssue = amt;
            }

            if (k.includes('offer for sale') && !issue.ofs) {
                const amt = normalizeAdminIssueSize(v);
                if (amt) issue.ofs = amt;
            }

            if (k === 'listing at' && !issue.listingAt) {
                issue.listingAt = v;
            }

            if (k.includes('bse script code') || k.includes('bse scrip code') || k.includes('nse symbol') || k === 'nse code' || k === 'bse code') {
                const parts = v.split('/').map(p => p.trim()).filter(Boolean);
                for (const p of parts) {
                    if (/^\d{6}$/.test(p) && !issue.bseCode) {
                        issue.bseCode = p;
                    } else if (/^[A-Z0-9&-]{2,20}$/i.test(p) && !['N/A', 'NIL', 'TBA', 'DESCRIPTION'].includes(p.toUpperCase()) && !issue.nseCode) {
                        issue.nseCode = p.toUpperCase();
                    }
                }
            }

            if (k === 'isin' && !issue.isinCode) {
                const isinMatch = v.match(/\b(IN[A-Z0-9]{10})\b/i);
                if (isinMatch) issue.isinCode = isinMatch[1].toUpperCase();
            }
        }

        // Parse Redesigned Chittorgarh Card Stats & Definition Lists (.ipo-facts)
        doc.querySelectorAll('.ipo-facts .ipo-stat').forEach(el => {
            const label = el.querySelector('.ipo-stat__label')?.textContent || '';
            const val = el.querySelector('.ipo-stat__value')?.textContent || '';
            const sub = el.querySelector('.ipo-stat__sub')?.textContent || '';
            applyChittorgarhFact(label, val, sub);
        });

        doc.querySelectorAll('.ipo-facts dl dt, dl.ipo-dl dt').forEach(dt => {
            const label = dt.textContent || '';
            const nextEl = dt.nextElementSibling;
            const val = (nextEl && nextEl.tagName === 'DD') ? (nextEl.textContent || '') : '';
            applyChittorgarhFact(label, val);
        });

        // Parse Redesigned Chittorgarh Timeline (#tentative-schedule / .ipo-tl__item)
        doc.querySelectorAll('.ipo-tl__item').forEach(el => {
            const itemKey = (el.getAttribute('data-key') || '').toLowerCase().trim();
            const itemLabel = (el.querySelector('.ipo-tl__label')?.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            const timeEl = el.querySelector('time');
            const dtAttr = (timeEl?.getAttribute('datetime') || '').trim();
            const dtText = (timeEl?.textContent || '').replace(/\s+/g, ' ').trim();
            const parsed = parseIpoDateSingle(dtAttr) || parseIpoDateSingle(dtText);
            if (!parsed) return;

            if ((itemKey === 'open' || itemLabel.includes('ipo open')) && !dates.openDate) {
                dates.openDate = parsed;
            } else if ((itemKey === 'close' || itemLabel.includes('ipo close')) && !dates.closeDate) {
                dates.closeDate = parsed;
            } else if ((itemKey === 'allotment' || itemLabel.includes('allotment')) && !dates.allotmentDate) {
                dates.allotmentDate = parsed;
            } else if ((itemKey === 'listing' || itemLabel.includes('listing') || itemLabel.includes('listed')) && !dates.listingDate) {
                dates.listingDate = parsed;
            }
        });

        // Parse Main & Legacy Tables
        const tables = doc.querySelectorAll('table');
        tables.forEach(table => {
            let priceDetailsCols = null;
            const rows = table.querySelectorAll('tr');
            rows.forEach(tr => {
                const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\s+/g, ' '));
                if (cells.length >= 2) {
                    const k = cells[0].toLowerCase();
                    applyChittorgarhFact(cells[0], cells[1]);

                    if (k === 'price details') {
                        priceDetailsCols = cells.slice(1).map(c => c.toUpperCase());
                    } else if (priceDetailsCols && k === 'open') {
                        priceDetailsCols.forEach((colName, idx) => {
                            const rawCell = (cells[idx + 1] || '').replace(/,/g, '');
                            const num = parseFloat(rawCell.replace(/[^0-9.]/g, ''));
                            if (!isNaN(num) && num > 0) {
                                if (colName.includes('BSE') && !issue.listingPriceBse) {
                                    issue.listingPriceBse = num;
                                }
                                if (colName.includes('NSE') && !issue.listingPriceNse) {
                                    issue.listingPriceNse = num;
                                }
                            }
                        });
                    }
                }
            });
        });

        if (!issue.ofs && /fresh\s+capital\s+only/i.test(saleType)) {
            issue.ofs = 'Nil';
        }

        if (/SME/i.test(issue.listingAt || '') || /\bSME\s+IPO\b/i.test(h1?.textContent || '') || (pageUrl && /\/ipo\/[^/]*sme[^/]*\//i.test(pageUrl))) {
            type = 'SME';
        }

        // Basis of Allotment date from FAQ or text
        doc.querySelectorAll('p, div, td').forEach(el => {
            if (dates.allotmentDate) return;
            const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
            if (text.includes('Basis of Allotment') && text.includes('done on')) {
                const match = text.match(/done on\s+([A-Za-z]+,\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}|[A-Za-z]+\s+\d{1,2},\s+\d{4})/i);
                if (match) {
                    const parsed = parseIpoDateSingle(match[1]);
                    if (parsed) dates.allotmentDate = parsed;
                }
            }
        });

        // Fallback: Extract Open / Close / Listing Dates from Chittorgarh timeline or overview text
        if (!dates.openDate || !dates.closeDate || !dates.listingDate) {
            const normPageText = pageText.replace(/\s+/g, ' ');
            const dateTokenPattern = '(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[,\\s]+)?(?:[A-Za-z]{3,9}\\s+\\d{1,2}|\\d{1,2}\\s+[A-Za-z]{3,9})[,\\s]+20\\d\\d';

            if (!dates.openDate || !dates.closeDate) {
                const narRe = new RegExp(`opens?(?:\\s+for\\s+subscription)?\\s+on\\s+(${dateTokenPattern})[\\s\\S]{0,60}?closes?\\s+on\\s+(${dateTokenPattern})`, 'i');
                const narMatch = normPageText.match(narRe);
                if (narMatch) {
                    if (!dates.openDate) dates.openDate = parseIpoDateSingle(narMatch[1]);
                    if (!dates.closeDate) dates.closeDate = parseIpoDateSingle(narMatch[2]);
                }
            }

            if (!dates.listingDate) {
                const listRe = new RegExp(`(?:listing date(?:\\s+fixed)?\\s+as|will list[^.]*?on)\\s+(${dateTokenPattern})`, 'i');
                const lm = normPageText.match(listRe);
                if (lm) dates.listingDate = parseIpoDateSingle(lm[1]);
            }

            if (!dates.openDate) {
                const openRe = new RegExp(`IPO\\s*Open(?:s|\\s*Date)?\\s*:?\\s*(${dateTokenPattern})`, 'i');
                const m = normPageText.match(openRe);
                if (m) dates.openDate = parseIpoDateSingle(m[1]);
            }

            if (!dates.closeDate) {
                const closeRe = new RegExp(`IPO\\s*Close(?:s|\\s*Date)?\\s*:?\\s*(${dateTokenPattern})`, 'i');
                const m = normPageText.match(closeRe);
                if (m) dates.closeDate = parseIpoDateSingle(m[1]);
            }

            if (!dates.openDate || !dates.closeDate) {
                const headerRangeRe = new RegExp(`(${dateTokenPattern})\\s*(?:to|[-–—])\\s*(${dateTokenPattern})`, 'i');
                const hm = normPageText.match(headerRangeRe);
                if (hm) {
                    if (!dates.openDate) dates.openDate = parseIpoDateSingle(hm[1]);
                    if (!dates.closeDate) dates.closeDate = parseIpoDateSingle(hm[2]);
                }
            }
        }

        // Derive Tentative Allotment date if missing
        if (!dates.allotmentDate && dates.closeDate) {
            const close = new Date(`${dates.closeDate}T00:00:00Z`);
            if (!isNaN(close.getTime())) {
                close.setUTCDate(close.getUTCDate() + 1);
                dates.allotmentDate = close.toISOString().slice(0, 10);
            }
        }

        // Parse Financials
        let bestFinCandidate = null;

        tables.forEach(table => {
            const text = (table.textContent || '').toLowerCase();
            if (text.includes('period ended') && (text.includes('asset') || text.includes('income') || text.includes('revenue') || text.includes('profit'))) {
                let tHeader = null;
                let tAsset = null;
                let tRev = null;
                let tExp = null;
                let tPrf = null;

                const rows = table.querySelectorAll('tr');
                rows.forEach(tr => {
                    const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\s+/g, ' '));
                    if (cells.length > 1) {
                        const label = cells[0].toLowerCase();
                        if (label.includes('period ended')) {
                            if (!tHeader) tHeader = cells;
                        } else if (label.includes('asset')) {
                            if (!tAsset) tAsset = cells;
                        } else if (label.includes('total income') || label.includes('total revenue') || (label.includes('revenue') && !label.includes('from operations'))) {
                            if (!tRev) tRev = cells;
                        } else if (label.includes('total expense') || label.includes('expense')) {
                            if (!tExp) tExp = cells;
                        } else if (label.includes('profit after tax') || label.includes('pat') || label.includes('net profit')) {
                            if (!tPrf) tPrf = cells;
                        }
                    }
                });

                if (tHeader && (tAsset || tRev || tPrf)) {
                    const periodCount = tHeader.length - 1;
                    if (!bestFinCandidate || periodCount > bestFinCandidate.periodCount) {
                        bestFinCandidate = {
                            tHeader,
                            tAsset,
                            tRev,
                            tExp,
                            tPrf,
                            periodCount
                        };
                    }
                }
            }
        });

        let headerRow = bestFinCandidate ? bestFinCandidate.tHeader : null;
        let assetRow = bestFinCandidate ? bestFinCandidate.tAsset : null;
        let revRow = bestFinCandidate ? bestFinCandidate.tRev : null;
        let expRow = bestFinCandidate ? bestFinCandidate.tExp : null;
        let prfRow = bestFinCandidate ? bestFinCandidate.tPrf : null;

        let fin = null;
        if (headerRow) {
            const periods = [];
            for (let i = 1; i < headerRow.length; i++) {
                const periodName = headerRow[i];
                if (!periodName) continue;
                periods.push({
                    rawPeriod: periodName,
                    ast: (assetRow && assetRow[i]) ? assetRow[i] : '-',
                    rev: (revRow && revRow[i]) ? revRow[i] : '-',
                    exp: (expRow && expRow[i]) ? expRow[i] : '-',
                    prf: (prfRow && prfRow[i]) ? prfRow[i] : '-'
                });
            }

            fin = {
                fy24: { yr: "FY-2024", ast: "-", rev: "-", exp: "-", prf: "-" },
                fy25: { yr: "FY-2025", ast: "-", rev: "-", exp: "-", prf: "-" },
                fy26: { yr: "FY-2026", ast: "-", rev: "-", exp: "-", prf: "-" },
                jun26: { yr: "30 Jun 2026", ast: "-", rev: "-", exp: "-", prf: "-" }
            };

            periods.forEach(p => {
                const text = p.rawPeriod;
                if ((text.includes('2024') && (text.includes('Mar') || text.includes('FY24'))) || text.includes('31 Mar 2024')) {
                    fin.fy24 = { yr: "FY-2024", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if ((text.includes('2025') && (text.includes('Mar') || text.includes('FY25'))) || text.includes('31 Mar 2025')) {
                    fin.fy25 = { yr: "FY-2025", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if ((text.includes('2026') && (text.includes('Mar') || text.includes('FY26'))) || text.includes('31 Mar 2026')) {
                    fin.fy26 = { yr: "FY-2026", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if (text.toLowerCase().includes('jun') || text.toLowerCase().includes('sep') || text.toLowerCase().includes('dec') || text.toLowerCase().includes('q1') || text.toLowerCase().includes('q2')) {
                    fin.jun26 = { yr: p.rawPeriod, ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                }
            });

            if (fin.fy26.ast === '-') {
                const p26 = periods.find(p => p.rawPeriod.includes('2026') && !p.rawPeriod.toLowerCase().includes('jun') && !p.rawPeriod.toLowerCase().includes('sep'));
                if (p26) {
                    fin.fy26 = { yr: "FY-2026", ast: p26.ast, rev: p26.rev, exp: p26.exp, prf: p26.prf };
                }
            }
            if (fin.jun26.ast === '-' && periods.length > 0) {
                const pFirst = periods[0];
                if (pFirst.rawPeriod.toLowerCase().includes('jun') || pFirst.rawPeriod.includes('30 Jun')) {
                    fin.jun26 = { yr: pFirst.rawPeriod, ast: pFirst.ast, rev: pFirst.rev, exp: pFirst.exp, prf: pFirst.prf };
                }
            }
        }

        // Parse Lots
        let lotRows = [];
        tables.forEach(table => {
            const text = table.textContent || '';
            if (text.includes('Retail (Min)') || (text.includes('Application') && text.includes('Lots') && text.includes('Shares'))) {
                const rows = table.querySelectorAll('tr');
                rows.forEach(tr => {
                    const cells = Array.from(tr.querySelectorAll('td')).map(td => td.textContent.trim());
                    if (cells.length >= 2) {
                        const appName = cells[0];
                        const lotNum = parseInt(cells[1].replace(/,/g, ''));
                        const sharesNum = cells[2] ? parseInt(cells[2].replace(/,/g, '').replace(/[^0-9]/g, '')) : 0;
                        if (appName && !isNaN(lotNum) && lotNum > 0) {
                            lotRows.push({ app: appName, lot: lotNum, shares: sharesNum });
                        }
                    }
                });
            }
        });

        // Fallback lotRaw from lotRows if missing in details table
        if (!issue.lotRaw && lotRows.length > 0) {
            const retailRow = lotRows.find(r => {
                const n = r.app.toLowerCase();
                return (n.includes('retail') || n.includes('individual') || n.includes('rii') || n.includes('(ind)')) && (n.includes('min') || !n.includes('max'));
            });
            if (retailRow && retailRow.lot > 0 && retailRow.shares > 0) {
                const perLot = Math.round(retailRow.shares / retailRow.lot);
                issue.lotRaw = perLot;
                issue.lotSize = `${perLot} Shares`;
            }
        }

        let customLots = null;
        if (lotRows.length > 0) {
            let retailLot = 1, shniLot = 14, bhniLot = 68;
            lotRows.forEach(r => {
                const n = r.app.toLowerCase();
                if ((n.includes('retail') || n.includes('individual') || n.includes('rii') || n.includes('(ind)')) && (n.includes('min') || !n.includes('max'))) {
                    retailLot = r.lot;
                } else if ((n.includes('small') || n.includes('s-hni') || n.includes('s-nii')) && (n.includes('min') || !n.includes('max'))) {
                    shniLot = r.lot;
                } else if (n.includes('big') || n.includes('b-hni') || n.includes('b-nii')) {
                    bhniLot = r.lot;
                }
            });
            customLots = [
                { app: "Retail Min", lot: retailLot },
                { app: "Small HNI", lot: shniLot },
                { app: "Big HNI", lot: bhniLot }
            ];
        }

        // Parse Valuation Ratios
        let valuation = {};
        tables.forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach(tr => {
                const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\s+/g, ' '));
                if (cells.length >= 2) {
                    const label = cells[0].toLowerCase();
                    if (label.includes('ronw') && !valuation.ronw) valuation.ronw = cells[cells.length - 1] || cells[1];
                    else if (label.includes('pat margin') && !valuation.patMargin) valuation.patMargin = cells[cells.length - 1] || cells[1];
                    else if (label.includes('ebitda margin') && !valuation.ebitdaMargin) valuation.ebitdaMargin = cells[cells.length - 1] || cells[1];
                    else if (label.includes('nav') && !valuation.nav) valuation.nav = cells[cells.length - 1] || cells[1];
                    else if (label.includes('eps') && !valuation.eps) valuation.eps = cells[cells.length - 1] || cells[1];
                    else if (label.includes('p/e') && !valuation.pe) valuation.pe = cells[cells.length - 1] || cells[1];
                }
            });
        });

        // Parse Reservation Quota
        let resQib = null, resNii = null, resRetail = null;
        tables.forEach(table => {
            let isResTable = false;
            let netCol = -1, totalCol = -1, sharesCol = -1;
            const rows = table.querySelectorAll('tr');
            rows.forEach(tr => {
                const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\s+/g, ' '));
                if (cells.length >= 2) {
                    const rowStr = cells.join(' ').toLowerCase();
                    if (rowStr.includes('investor category') || rowStr.includes('issue reservation')) {
                        isResTable = true;
                        cells.forEach((c, idx) => {
                            const low = c.toLowerCase();
                            if (low === 'shares' || low.includes('shares')) {
                                if (sharesCol === -1) sharesCol = idx;
                            } else if (low.includes('% of net issue') || low.includes('net issue') || low.includes('net offer')) {
                                netCol = idx;
                            } else if (low.includes('% of total issue') || low.includes('total issue') || low.includes('% of issue') || low.includes('% of offer')) {
                                totalCol = idx;
                            }
                        });
                    }
                }
            });

            if (isResTable) {
                rows.forEach(tr => {
                    const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\s+/g, ' '));
                    if (cells.length >= 2) {
                        const firstCell = cells[0].trim();
                        const cat = firstCell.toLowerCase();
                        const isSub = /^[\-\u2010-\u2015\u2212•]/.test(firstCell) || cat.includes('anchor') || cat.includes('bnii') || cat.includes('snii') || cat.includes('market maker');

                        const getQuota = (rCells) => {
                            let pct = null, shares = null;
                            if (sharesCol !== -1 && rCells[sharesCol]) {
                                const clean = rCells[sharesCol].replace(/,/g, '').trim();
                                if (/^\d+$/.test(clean) && parseInt(clean) > 0) shares = parseInt(clean).toLocaleString('en-IN');
                            }
                            if (netCol !== -1 && rCells[netCol]) {
                                const m = rCells[netCol].match(/(\d+(?:\.\d+)?)\s*%/);
                                if (m) pct = m[1] + '%';
                            }
                            if (!pct && totalCol !== -1 && rCells[totalCol]) {
                                const m = rCells[totalCol].match(/(\d+(?:\.\d+)?)\s*%/);
                                if (m) pct = m[1] + '%';
                            }
                            if (!pct) {
                                for (let i = rCells.length - 1; i >= 1; i--) {
                                    const m = rCells[i].match(/(\d+(?:\.\d+)?)\s*%/);
                                    if (m) { pct = m[1] + '%'; break; }
                                }
                            }
                            return { pct, shares };
                        };

                        if (!isSub) {
                            if (cat === 'qib' || cat.startsWith('qib ') || cat.startsWith('qib(') || cat.includes('qualified institutional')) {
                                if (!resQib) resQib = getQuota(cells);
                            } else if (cat.startsWith('nii') || cat.includes('non-institutional') || cat.includes('non institutional') || cat.startsWith('hni')) {
                                if (!resNii) resNii = getQuota(cells);
                            } else if (cat.startsWith('retail') || cat.startsWith('rii') || cat.includes('individual investor')) {
                                if (!resRetail) resRetail = getQuota(cells);
                            }
                        }
                    }
                });
            }
        });

        let reservation = null;
        if (resQib?.pct || resNii?.pct || resRetail?.pct) {
            reservation = [
                { category: "QIB", percentage: resQib?.pct || "0%", ...(resQib?.shares ? { shares: resQib.shares } : {}) },
                { category: "NII (HNI)", percentage: resNii?.pct || "0%", ...(resNii?.shares ? { shares: resNii.shares } : {}) },
                { category: "Retail", percentage: resRetail?.pct || "0%", ...(resRetail?.shares ? { shares: resRetail.shares } : {}) }
            ];
        }

        // Parse IPO Registrar block (card containing a.registrar-name / h2 "IPO Registrar")
        let registrar = null;
        const regNameEl = doc.querySelector('a.registrar-name');
        let rawRegName = regNameEl ? regNameEl.textContent.replace(/\s+/g, ' ').trim() : '';
        let regScope = regNameEl ? regNameEl.parentElement?.parentElement : null;
        if (!regScope) {
            const headings = Array.from(doc.querySelectorAll('h2, h3, h4'));
            const regH = headings.find(h => /ipo\s*registrar/i.test(h.textContent || ''));
            if (regH) {
                regScope = regH.parentElement;
                if (!rawRegName) rawRegName = regScope?.querySelector('a')?.textContent.replace(/\s+/g, ' ').trim() || '';
            }
        }
        let rawRegUrl = regScope?.querySelector('a.registrar-website')?.getAttribute('href')?.trim() || '';
        let regMobile = '';
        let regEmail = '';
        if (regScope) {
            regScope.querySelectorAll('ul.registrar-info li').forEach(li => {
                const txt = (li.textContent || '').replace(/\s+/g, ' ').trim();
                if (li.querySelector('.fa-phone') && !regMobile && txt && !/visit\s*website/i.test(txt)) {
                    regMobile = txt;
                }
                if ((li.querySelector('.fa-envelope') || txt.includes('@')) && !regEmail && txt.includes('@')) {
                    regEmail = txt;
                }
            });
        }
        if (!rawRegUrl) {
            const candidateRegLinks = Array.from(doc.querySelectorAll('a.registrar-website'));
            const nonContactLink = candidateRegLinks.find(a => {
                const card = a.closest('.card') || a.parentElement?.parentElement?.parentElement;
                const heading = card?.querySelector('h2, h3, h4')?.textContent?.trim() || '';
                return !/^contact\s*details?$/i.test(heading);
            });
            rawRegUrl = nonContactLink?.getAttribute('href')?.trim() || '';
        }
        if (rawRegName || rawRegUrl) {
            const matchedMaster = findRegistrarOptionMatch(rawRegUrl, rawRegName, '');
            registrar = matchedMaster ? {
                registrarId: matchedMaster.id || detectCanonicalRegistrarId(`${matchedMaster.name} ${matchedMaster.url}`),
                regName: matchedMaster.name,
                regWeb: matchedMaster.website || cleanRegistrarHost(matchedMaster.url),
                regMobile,
                regEmail,
                registrarUrl: matchedMaster.url
            } : {
                registrarId: '',
                regName: rawRegName,
                regWeb: cleanRegistrarHost(rawRegUrl),
                regMobile,
                regEmail,
                registrarUrl: rawRegUrl
            };
        }

        // Parse Company Contact Details block (h2 "Contact Details")
        let companyContact = null;
        const contactHeading = Array.from(doc.querySelectorAll('h2, h3, h4')).find(h => /^contact\s*details?$/i.test((h.textContent || '').replace(/\s+/g, ' ').trim()));
        if (contactHeading) {
            const cScope = contactHeading.closest('.card') || contactHeading.parentElement;
            if (cScope) {
                const ccName = cScope.querySelector('strong')?.textContent?.replace(/\s+/g, ' ').trim() || '';
                const addrParts = [];
                Array.from(cScope.children).forEach(child => {
                    if (child.tagName !== 'DIV') return;
                    if (child.querySelector('strong') && addrParts.length === 0) return;
                    const innerDivs = child.querySelectorAll('div');
                    if (innerDivs.length > 0) {
                        innerDivs.forEach(dEl => {
                            const line = (dEl.textContent || '').replace(/\s+/g, ' ').trim();
                            if (line) addrParts.push(line);
                        });
                    } else {
                        const line = (child.textContent || '').replace(/\s+/g, ' ').trim();
                        if (line) addrParts.push(line);
                    }
                });
                const ccAddress = addrParts.join(' ').replace(/\s*,\s*/g, ', ').replace(/,\s*,+/g, ',').replace(/\s+/g, ' ').replace(/^,\s*|\s*,\s*$/g, '').trim();
                let ccPhone = '';
                let ccEmail = '';
                let ccWebsite = cScope.querySelector('a.registrar-website')?.getAttribute('href')?.trim() || '';
                cScope.querySelectorAll('ul.registrar-info li').forEach(li => {
                    const txt = (li.textContent || '').replace(/\s+/g, ' ').trim();
                    if (li.querySelector('.fa-phone') && !ccPhone && txt && !/visit\s*website/i.test(txt)) {
                        ccPhone = txt;
                    }
                    if ((li.querySelector('.fa-envelope') || txt.includes('@')) && !ccEmail && txt.includes('@')) {
                        ccEmail = txt;
                    }
                    if (!ccWebsite && (li.querySelector('.fa-globe') || li.querySelector('a[href]'))) {
                        const href = li.querySelector('a[href]')?.getAttribute('href')?.trim() || '';
                        if (/^https?:\/\//i.test(href) && !href.includes('chittorgarh.com')) ccWebsite = href;
                    }
                });
                if (!ccWebsite) {
                    const extLink = Array.from(cScope.querySelectorAll('a[href]')).find(a => {
                        const href = (a.getAttribute('href') || '').trim();
                        return /^https?:\/\//i.test(href) && !href.includes('chittorgarh.com');
                    });
                    if (extLink) ccWebsite = (extLink.getAttribute('href') || '').trim();
                }
                if (ccName || ccAddress || ccPhone || ccEmail || ccWebsite) {
                    companyContact = {
                        name: ccName,
                        address: ccAddress,
                        phone: ccPhone,
                        email: ccEmail,
                        website: ccWebsite
                    };
                }
            }
        }

        return {
            name,
            type,
            dates: Object.keys(dates).length > 0 ? dates : null,
            issue: Object.keys(issue).length > 0 ? issue : null,
            fin,
            customLots,
            valuation: Object.keys(valuation).length > 0 ? valuation : null,
            reservation,
            registrar,
            companyContact
        };
    } catch (err) {
        console.error("DOMParser Chittorgarh Error:", err);
        return null;
    }
}

// લોકલ ડેવલપમેન્ટ પર હોઈએ ત્યારે જ Port 3001 બેકએન્ડ અજમાવો (લાઈવ સાઈટ પર 3.5s વેડફ્યા વગર સીધા ક્લાઉડ પર જશે)
async function tryLocalBackendChittorgarh(keyOrUrl) {
    const host = (typeof window !== 'undefined' && window.location && window.location.hostname) || '';
    if (host !== 'localhost' && host !== '127.0.0.1') return null;

    const { fullUrl } = cleanChittorgarhUrl(keyOrUrl);
    if (!fullUrl) return null;

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(`http://localhost:3001/api/fetch-chittorgarh-details?url=${encodeURIComponent(fullUrl)}`, {
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (res.ok) {
            const json = await res.json();
            if (json.success && (json.details || json.subscription)) {
                return {
                    details: json.details || null,
                    subscription: json.subscription || null,
                    source: 'local-backend'
                };
            }
        }
    } catch (e) {
        console.log("Local backend not active, switching to Cloud Sync:", e.message);
    }
    return null;
}

// ==========================================
// UNIFIED CLOUD RUNNER & CLOUDFLARE WORKER ENGINE
// ==========================================
const GH_OWNER_REPO = 'mehul2687/live-ipo-website';
const GH_SYNC_WORKFLOW = 'sync.yml';
const GH_TOKEN_STORAGE_KEY = 'live_ipo_github_token';
const SYNC_WORKER_URL = 'https://liveipo-sync.mehul2687.workers.dev';
const SYNC_ADMIN_PIN_KEY = 'live_ipo_sync_pin';

function getStoredGithubToken() {
    return (localStorage.getItem(GH_TOKEN_STORAGE_KEY) || '').trim();
}

function getStoredAdminPin() {
    return (localStorage.getItem(SYNC_ADMIN_PIN_KEY) || '').trim();
}

async function checkSyncWorkerHealth(force = false) {
    if (!force && window._workerHealth && window._workerHealth.reachable) {
        return window._workerHealth;
    }
    try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`${SYNC_WORKER_URL}/health?_t=${Date.now()}`, {
            signal: controller.signal,
            cache: 'no-store'
        });
        clearTimeout(tid);
        if (res.ok) {
            const j = await res.json();
            window._workerHealth = {
                reachable: true,
                hasToken: Boolean(j && j.hasToken),
                requiresPin: Boolean(j && j.requiresPin),
                cloudProxy: Boolean(j && j.cloudProxy),
                hybridArchive: Boolean(j && j.hybridArchive),
                smartCron: Boolean(j && j.smartCron),
                smartSchedule: (j && j.smartSchedule) || ''
            };
            return window._workerHealth;
        }
    } catch (e) {
        console.log("Worker health probe skipped/failed:", e.message);
    }
    window._workerHealth = { reachable: false, hasToken: false, requiresPin: false, smartCron: false, smartSchedule: '' };
    return window._workerHealth;
}

function updateSyncTokenButtonUi(verifiedOk = null) {
    const cronBadge = document.getElementById('smartCronBadge');
    if (cronBadge) {
        if (window._workerHealth && window._workerHealth.smartCron) {
            cronBadge.innerText = '🤖 Smart Auto: 5m (Market) / 30m';
            cronBadge.style.background = '#f0fdf4';
            cronBadge.style.color = '#166534';
            cronBadge.style.borderColor = '#bbf7d0';
            cronBadge.title = window._workerHealth.smartSchedule || 'Mon–Fri 09:30–17:30 IST (Every 5m) + 30m GitHub Sync';
        } else {
            cronBadge.innerText = '🕒 Auto-Sync: Every 30m (GitHub)';
            cronBadge.style.background = '#eff6ff';
            cronBadge.style.color = '#1e40af';
            cronBadge.style.borderColor = '#bfdbfe';
            cronBadge.title = 'Cloudflare Worker Cron અપડેટ ન થાય ત્યાં સુધી 30m GitHub Auto-Sync ચાલુ છે';
        }
    }

    const btn = document.getElementById('btnGithubToken');
    if (!btn) return;

    if (window._workerHealth && window._workerHealth.hasToken) {
        btn.innerText = '☁️ Cloud Ready ✅';
        btn.style.background = '#dcfce7';
        btn.style.color = '#166534';
        btn.style.borderColor = '#bbf7d0';
        btn.title = 'Cloudflare Cloud Sync સક્રિય છે — બધા બ્રાઉઝરમાં GitHub Token વગર કામ કરશે';
        return;
    }

    const token = getStoredGithubToken();
    if (!token) {
        btn.innerText = '🔑 Connect Token ⚠️';
        btn.style.background = '#fef3c7';
        btn.style.color = '#92400e';
        btn.style.borderColor = '#fde68a';
        btn.title = 'ક્લાઉડ ઓટો-સિંક ચાલુ કરવા માટે એકવાર GitHub Token સેટ કરો';
        return;
    }

    if (verifiedOk === false) {
        btn.innerText = '🔑 Token Invalid ⚠️';
        btn.style.background = '#fee2e2';
        btn.style.color = '#991b1b';
        btn.style.borderColor = '#fecaca';
        btn.title = 'સેવ કરેલો GitHub Token અમાન્ય છે — ક્લિક કરીને નવો ટોકન દાખલ કરો';
        return;
    }

    btn.innerText = '🔑 Sync Ready ✅';
    btn.style.background = '#dcfce7';
    btn.style.color = '#166534';
    btn.style.borderColor = '#bbf7d0';
    btn.title = 'GitHub Cloud Sync સક્રિય છે (ટોકન બદલવા માટે ક્લિક કરો)';
}

async function validateGithubToken(token) {
    const clean = (token || '').trim();
    if (!clean) {
        return { valid: false, reason: 'missing', message: 'GitHub Token ખાલી છે.' };
    }

    try {
        const res = await fetch(`https://api.github.com/repos/${GH_OWNER_REPO}`, {
            headers: {
                'Authorization': `Bearer ${clean}`,
                'Accept': 'application/vnd.github+json'
            },
            cache: 'no-store'
        });

        if (res.status === 401) {
            return {
                valid: false,
                reason: 'invalid',
                message: 'આ GitHub Token અમાન્ય અથવા એક્સપાયર (401) થયો છે.'
            };
        }
        if (res.status === 403 || res.status === 404) {
            return {
                valid: false,
                reason: 'no_access',
                message: `આ ટોકનને ${GH_OWNER_REPO} રિપોઝિટરીની એક્સેસ નથી (HTTP ${res.status}).`
            };
        }
        if (!res.ok) {
            return {
                valid: false,
                reason: 'http_error',
                message: `GitHub ચકાસણીમાં ક્ષતિ આવી (HTTP ${res.status}).`
            };
        }

        // Classic PAT returns x-oauth-scopes; Fine-Grained PAT returns null
        const scopesHeader = res.headers.get('x-oauth-scopes');
        if (scopesHeader !== null) {
            const scopes = scopesHeader.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
            const hasRepo = scopes.includes('repo') || scopes.includes('public_repo');
            const hasWorkflow = scopes.includes('workflow');
            if (!hasRepo || !hasWorkflow) {
                return {
                    valid: false,
                    reason: 'missing_scopes',
                    message: `આ Classic Token માં જરૂરી સ્કોપ ખૂટે છે! GitHub માં 'repo' અને 'workflow' બંને ચેકબોક્સ ટીક હોવા જરૂરી છે. (મળેલા સ્કોપ: ${scopesHeader || 'કોઈ નહીં'})`
                };
            }
        }

        return { valid: true };
    } catch (e) {
        return {
            valid: false,
            reason: 'network',
            message: `GitHub સાથે કનેક્ટ ન થઈ શક્યું: ${e.message}`
        };
    }
}

async function ensureSyncTransport() {
    // ૧. પહેલા Cloudflare Worker ચકાસો (જેથી બ્રાઉઝરમાં કોઈ GitHub Token વગર જ Sync ચાલે)
    const wh = await checkSyncWorkerHealth(true);
    updateSyncTokenButtonUi();

    if (wh.hasToken) {
        const sessionToken = getStoredAdminToken();
        if (sessionToken) {
            return { mode: 'worker', token: sessionToken, pin: '' };
        }
        let pin = getStoredAdminPin();
        if (wh.requiresPin && !pin) {
            const entered = prompt('🔐 Cloudflare Worker માટે તમારો Admin Sync PIN દાખલ કરો:');
            if (entered === null || !entered.trim()) {
                throw new Error('Admin Sync PIN દાખલ કરેલો નથી.');
            }
            pin = entered.trim();
            localStorage.setItem(SYNC_ADMIN_PIN_KEY, pin);
        }
        return { mode: 'worker', pin };
    }

    // ૨. Fallback: જો Worker માં GITHUB_PAT હજુ સેટ ન થયું હોય તો Local GitHub Token વાપરો
    let token = getStoredGithubToken();
    if (!token) {
        await window.configureGithubToken(true);
        token = getStoredGithubToken();
        if (!token) {
            throw new Error(
                wh.reachable
                    ? 'Cloudflare Worker માં GITHUB_PAT Secret હજુ સેટ નથી અને લોકલ ટોકન પણ નથી. Cloudflare Settings માં GITHUB_PAT સેવ કરો અથવા "🔑 Connect Token" થી PAT નાખો.'
                    : 'GitHub Token સેટ કરેલો નથી. ઓટો-સિંક ચલાવવા માટે ઉપર "🔑 Connect Token" પર ક્લિક કરીને PAT ટોકન સેટ કરો.'
            );
        }
    }
    return { mode: 'direct', token };
}

async function dispatchCloudSync(targetIpoId = '', syncMode = 'all', transport = null, targetChittorgarhUrl = '') {
    try {
        const activeTransport = transport || await ensureSyncTransport();
        const cleanUrl = String(targetChittorgarhUrl || '').trim();

        if (activeTransport.mode === 'worker') {
            const headers = getAdminAuthHeaders({ 'Content-Type': 'application/json' });

            const workerBody = {
                targetIpoId: targetIpoId || '',
                syncMode: (targetIpoId || cleanUrl) ? 'single' : (syncMode || 'all')
            };
            if (cleanUrl) {
                workerBody.targetChittorgarhUrl = cleanUrl;
            }

            const res = await fetch(`${SYNC_WORKER_URL}/dispatch`, {
                method: 'POST',
                headers,
                body: JSON.stringify(workerBody)
            });

            let data = {};
            try { data = await res.json(); } catch (_) {}

            if (res.ok && data.ok) {
                updateSyncTokenButtonUi(true);
                return {
                    ok: true,
                    status: res.status,
                    dispatchStartedAt: data.dispatchStartedAt || (Date.now() - 8000)
                };
            }

            if (res.status === 401) {
                localStorage.removeItem(SYNC_ADMIN_PIN_KEY);
                clearAdminSessionAndRedirect(true);
            }
            return {
                ok: false,
                status: res.status,
                error: data.error || `Cloudflare Worker HTTP ${res.status}`
            };
        }

        const activeToken = (activeTransport.token || getStoredGithubToken() || '').trim();
        if (!activeToken) {
            return {
                ok: false,
                status: 401,
                error: 'GitHub Token સેટ કરેલો નથી. ઉપર "🔑 Connect Token" બટનથી એકવાર ટોકન સેટ કરો.'
            };
        }

        const inputs = {
            sync_mode: (targetIpoId || cleanUrl) ? 'single' : (syncMode || 'all')
        };
        if (targetIpoId) {
            inputs.target_ipo_id = targetIpoId;
        }
        if (cleanUrl) {
            inputs.target_chittorgarh_url = cleanUrl;
        }

        const dispatchStartedAt = Date.now() - 8000;
        const res = await fetch(`https://api.github.com/repos/${GH_OWNER_REPO}/actions/workflows/${GH_SYNC_WORKFLOW}/dispatches`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${activeToken}`,
                'Accept': 'application/vnd.github+json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                ref: 'main',
                inputs
            })
        });

        if (res.status === 204 || res.ok) {
            updateSyncTokenButtonUi(true);
            return { ok: true, status: res.status, dispatchStartedAt };
        }

        let errMsg = `HTTP ${res.status}`;
        try {
            const errJson = await res.json();
            if (errJson && errJson.message) errMsg = `${errJson.message} (HTTP ${res.status})`;
        } catch (_) {}

        if (res.status === 401) {
            updateSyncTokenButtonUi(false);
            errMsg = 'GitHub Token અમાન્ય અથવા એક્સપાયર (401) છે. "🔑 Token" બટન પર ક્લિક કરીને નવો PAT ટોકન અપડેટ કરો.';
        } else if (res.status === 403) {
            updateSyncTokenButtonUi(false);
            errMsg = 'GitHub Token ને "workflow" / Actions (Read & Write) પરમિશન નથી (403).';
        }

        return { ok: false, status: res.status, error: errMsg };
    } catch (e) {
        return { ok: false, status: 0, error: `નેટવર્ક ક્ષતિ: ${e.message}` };
    }
}

async function fetchLatestWorkflowRun(transport, dispatchStartedAt, matchedRunId = null) {
    try {
        if (transport && transport.mode === 'worker') {
            const headers = getAdminAuthHeaders();
            const qs = new URLSearchParams({
                since: String(dispatchStartedAt || 0),
                runId: matchedRunId ? String(matchedRunId) : '',
                _t: String(Date.now())
            });
            const res = await fetch(`${SYNC_WORKER_URL}/status?${qs.toString()}`, {
                headers,
                cache: 'no-store'
            });
            if (!res.ok) return { apiOk: false, status: res.status, run: null };
            const json = await res.json();
            return { apiOk: Boolean(json && json.ok), status: res.status, run: (json && json.run) || null };
        }

        const token = transport && transport.token ? transport.token : getStoredGithubToken();
        const res = await fetch(
            `https://api.github.com/repos/${GH_OWNER_REPO}/actions/workflows/${GH_SYNC_WORKFLOW}/runs?event=workflow_dispatch&per_page=6&_t=${Date.now()}`,
            {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/vnd.github+json'
                },
                cache: 'no-store'
            }
        );
        if (!res.ok) return { apiOk: false, status: res.status, run: null };
        const json = await res.json();
        const runs = Array.isArray(json.workflow_runs) ? json.workflow_runs : [];
        let run = null;
        if (matchedRunId) {
            run = runs.find(r => r.id === matchedRunId) || null;
        }
        if (!run) {
            run = runs.find(r => new Date(r.created_at).getTime() >= dispatchStartedAt) || null;
        }
        return { apiOk: true, status: res.status, run };
    } catch (e) {
        return { apiOk: false, status: 0, run: null };
    }
}

async function runUnifiedCloudSync({ ipoId = '', chittorgarhUrl = '', syncMode = 'all', onStatus = null } = {}) {
    const transport = await ensureSyncTransport();

    const notify = (msg, phase = 'info') => {
        if (typeof onStatus === 'function') onStatus(msg, phase);
    };

    notify('⏳ GitHub Cloud Runner શરૂ થઈ રહ્યું છે...', 'dispatch');

    const preCloudData = await fetchAdminDataFromCloud();
    const preUpdatedAt = ipoId && preCloudData[ipoId] ? (preCloudData[ipoId].lastUpdated || null) : null;

    const dispatch = await dispatchCloudSync(ipoId, syncMode, transport, chittorgarhUrl);
    if (!dispatch.ok) {
        throw new Error(dispatch.error || 'GitHub Actions ટ્રિગર થઈ શક્યું નહીં.');
    }

    const startTime = Date.now();
    const maxAttempts = 36; // 36 * 2.5s = 90s max
    let matchedRunId = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        await new Promise(r => setTimeout(r, 2500));
        const elapsedSec = Math.round((Date.now() - startTime) / 1000);

        const { apiOk, run } = await fetchLatestWorkflowRun(transport, dispatch.dispatchStartedAt, matchedRunId);
        if (run) {
            matchedRunId = run.id;
            if (run.status === 'completed') {
                if (run.conclusion === 'success') {
                    notify('✅ Cloud Sync પૂર્ણ! નવો ડેટા લોડ થઈ રહ્યો છે...', 'success');
                    const freshData = await fetchAdminDataFromCloud({ strictCloud: true });
                    return {
                        ok: true,
                        allData: freshData,
                        ipo: ipoId ? (freshData[ipoId] || null) : null,
                        run
                    };
                }

                // ડબલ-ચેક: જો રનરમાં કોઈ ગિટ પુશ વોર્નિંગ આવી હોય છતાં JSONBin માં ડેટા અપડેટ થઈ ગયો હોય
                const freshCheck = await fetchAdminDataFromCloud({ strictCloud: true });
                if (freshCheck && ipoId && freshCheck[ipoId]) {
                    const freshIpo = freshCheck[ipoId];
                    if (freshIpo.lastUpdated && freshIpo.lastUpdated !== preUpdatedAt) {
                        notify('✅ Cloud Sync પૂર્ણ થયું!', 'success');
                        return { ok: true, allData: freshCheck, ipo: freshIpo, run };
                    }
                }

                throw new Error(`GitHub Cloud Sync નિષ્ફળ ગયો (${run.conclusion}). Logs: ${run.html_url}`);
            } else if (run.status === 'in_progress') {
                notify(`🚀 Chittorgarh પરથી લાઈવ ડેટા સ્ક્રૅપ થઈ રહ્યો છે... (${elapsedSec}s)`, 'running');
            } else {
                notify(`⏳ Cloud Runner કતારમાં છે (${run.status})... (${elapsedSec}s)`, 'queued');
            }
        } else {
            notify(`⏳ Cloud Runner કનેક્ટ થઈ રહ્યું છે... (${elapsedSec}s)`, 'queued');
            // Fallback check ONLY if GitHub Runs API wasn't reachable and JSONBin updated cleanly
            if (!apiOk && ipoId) {
                const fresh = await fetchAdminDataFromCloud();
                if (fresh[ipoId] && fresh[ipoId].lastUpdated && fresh[ipoId].lastUpdated !== preUpdatedAt) {
                    return { ok: true, allData: fresh, ipo: fresh[ipoId], run: null };
                }
            }
        }
    }

    throw new Error('90 સેકન્ડ પછી પણ Cloud Sync પૂર્ણ થયું નથી. GitHub Actions હજુ બેકગ્રાઉન્ડમાં ચાલુ હોઈ શકે છે — થોડીવાર પછી Page Refresh કરો.');
}

function hasCoreIpoData(ipo) {
    return Boolean(
        ipo &&
        ((ipo.openDate && ipo.openDate !== 'N/A') ||
         (ipo.priceBand && ipo.priceBand !== '₹-') ||
         (ipo.totalSize && ipo.totalSize !== 'N/A'))
    );
}

// ફોર્મમાં Chittorgarh પરથી ઓટો-ફેચ કરીને તમામ ઇનપુટ ભરવા માટેનું મુખ્ય ફંક્શન
window.fetchAndAutoFillFromChittorgarh = async function() {
    const keyInput = document.getElementById('adm_chittorgarhKey');
    const rawVal = keyInput ? keyInput.value.trim() : '';

    if (!rawVal) {
        alert('⚠️ કૃપા કરીને પહેલા Chittorgarh IPO ની URL અથવા Key પેસ્ટ કરો.\nઉદાહરણ તરીકે: https://www.chittorgarh.com/ipo/mksons-fine-jewels-ipo/3100/');
        if (keyInput) keyInput.focus();
        return;
    }

    const btn = document.getElementById('btnFetchChittorgarhForm');
    const icon = document.getElementById('fetchSpinIcon');
    const txt = document.getElementById('fetchBtnText');
    const statusSpan = document.getElementById('formFetchStatus');

    const setStatus = (msg, color = '#0284c7') => {
        if (!statusSpan) return;
        statusSpan.style.display = 'inline-block';
        statusSpan.style.color = color;
        statusSpan.innerText = msg;
    };

    if (btn) btn.disabled = true;
    if (icon) icon.className = 'spin-anim';
    if (txt) txt.innerText = 'Fetching Live Data...';
    setStatus('⏳ Chittorgarh કનેક્શન તપાસી રહ્યા છીએ...', '#0284c7');

    try {
        // ૧. પહેલા URL સ્લગ પરથી Company Name કાઢો, અને ત્યારબાદ જ Unique Code (ID) બનાવો
        const isBasicLocked = Boolean(
            document.getElementById('lock_manual_basic')?.checked ||
            document.getElementById('lock_manual_all')?.checked
        );
        const formBasicName = document.getElementById('adm_name')?.value.trim() || '';
        const formBasicType = document.getElementById('adm_type')?.value || '';
        const formBasicLogo = document.getElementById('adm_logo')?.value.trim() || '';
        const formBasicAbout = document.getElementById('adm_about')?.value || '';

        const nameInput = document.getElementById('adm_name');
        let companyName = formBasicName;
        if (!isBasicLocked && (!companyName || /^new ipo$/i.test(companyName) || /\btest\b/i.test(companyName))) {
            const slugMatch = rawVal.match(/\/ipo\/([^\/]+)/);
            if (slugMatch) {
                const words = slugMatch[1].replace(/-ipo$/i, '').split('-').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                if (words) {
                    companyName = words + ' IPO Details';
                    if (nameInput) nameInput.value = companyName;
                }
            }
        }

        const idInput = document.getElementById('adm_id');
        let ipoId = idInput ? idInput.value.trim().toUpperCase() : '';
        if (!ipoId || (!currentEditingId && !isManualId && /^IPO\d{3}$/.test(ipoId) && companyName && !/^new ipo$/i.test(companyName))) {
            autoGenerateIpoCode();
            ipoId = idInput ? idInput.value.trim().toUpperCase() : 'IPO' + Math.floor(100 + Math.random() * 900);
            if (idInput) idInput.value = ipoId;
        }

        // ૨. લોકલહોસ્ટ પર લોકલ બેકએન્ડ ચાલુ હોય તો તેનો ઉપયોગ કરો, નહીંતર Cloud Sync પહેલા ટોકન ચકાસો
        const currentAllotmentLink = document.getElementById('adm_allotmentLink')?.value.trim() || '';
        const localData = await tryLocalBackendChittorgarh(rawVal);
        let populatedIpo = null;

        if (localData && localData.details) {
            let dbData = await fetchAdminDataFromCloud({ strictCloud: true });
            const isNewBeforeFetch = !currentEditingId && !dbData[ipoId];
            let existing = dbData[ipoId] || {};
            const d = localData.details;
            existing = {
                ...existing,
                id: ipoId,
                name: isBasicLocked ? (formBasicName || existing.name || 'New IPO') : (d.name || companyName || existing.name || 'New IPO'),
                chittorgarhKey: rawVal,
                type: isBasicLocked ? (formBasicType || existing.type || 'Mainboard') : (d.type || formBasicType || existing.type || 'Mainboard'),
                manualBasicInfo: Boolean(document.getElementById('lock_manual_basic')?.checked),
                isPublished: (isNewBeforeFetch && existing.isPublished === undefined) ? Boolean(document.getElementById('adm_isPublished')?.checked) : (existing.isPublished !== false),
                awaitingNewIpoTelegram: Boolean((existing.awaitingNewIpoTelegram || isNewBeforeFetch) && !existing.newIpoPosterSent)
            };
            if (isBasicLocked) {
                existing.logo = formBasicLogo;
                existing.about = formBasicAbout;
            } else {
                if (formBasicLogo) existing.logo = formBasicLogo;
                if (formBasicAbout) existing.about = formBasicAbout;
            }
            const flatDetails = {
                ...d,
                ...(d.dates || {}),
                ...(d.issue || {})
            };
            const basicSkipFields = new Set(['about']);
            const fillFields = ['openDate', 'closeDate', 'allotmentDate', 'listingDate', 'priceBand', 'cutOff', 'lotRaw', 'lotSize', 'totalSize', 'freshIssue', 'ofs', 'faceValue', 'empDiscount', 'listingAt', 'bseCode', 'nseCode', 'isinCode', 'about', 'fin', 'valuation', 'reservation', 'customLots', 'subShares', 'subApps'];
            for (const f of fillFields) {
                if (isBasicLocked && basicSkipFields.has(f)) continue;
                if (flatDetails[f] !== undefined && flatDetails[f] !== null && flatDetails[f] !== '') {
                    existing[f] = flatDetails[f];
                }
            }
            if (d.registrar) {
                const matchedLocalReg = findRegistrarOptionMatch(d.registrar.registrarUrl, d.registrar.regName, d.registrar.regWeb);
                const resolvedUrl = (matchedLocalReg && matchedLocalReg.url) || d.registrar.registrarUrl || '';
                if (!currentAllotmentLink) {
                    existing.registrarUrl = resolvedUrl;
                } else {
                    existing.registrarUrl = currentAllotmentLink;
                }
                const sameAsExistingUrl = !currentAllotmentLink || !matchedLocalReg || findRegistrarOptionMatch(currentAllotmentLink)?.id === (matchedLocalReg?.id || d.registrar.registrarId);
                if (sameAsExistingUrl) {
                    existing.registrarId = (matchedLocalReg && matchedLocalReg.id) || d.registrar.registrarId || '';
                    existing.regName = (matchedLocalReg && matchedLocalReg.name) || d.registrar.regName || '';
                    existing.regWeb = (matchedLocalReg && matchedLocalReg.website) || d.registrar.regWeb || '';
                    if (d.registrar.regMobile) existing.regMobile = d.registrar.regMobile;
                    if (d.registrar.regEmail) existing.regEmail = d.registrar.regEmail;
                }
            }
            const isContactLocked = Boolean(
                document.getElementById('lock_manual_contact')?.checked ||
                document.getElementById('lock_manual_all')?.checked
            );
            if (!isContactLocked && d.companyContact) {
                if (d.companyContact.name) existing.companyContactName = d.companyContact.name;
                if (d.companyContact.address) existing.companyContactAddress = d.companyContact.address;
                if (d.companyContact.phone) existing.companyContactPhone = d.companyContact.phone;
                if (d.companyContact.email) existing.companyContactEmail = d.companyContact.email;
                if (d.companyContact.website) existing.companyContactWebsite = d.companyContact.website;
            }
            existing.manualCompanyContact = Boolean(document.getElementById('lock_manual_contact')?.checked);
            dbData[ipoId] = existing;
            await saveAdminDataToCloud(dbData, {
                upsertMeta: { action: 'upsert', ipoId, ipoData: existing, deferNewIpoPoster: true }
            });
            populatedIpo = existing;
        } else {
            // Cloud Sync માટે પહેલા Worker અથવા Local ટોકન ચકાસો (જેથી ટોકન વગર JSONBin માં અધૂરો રેકોર્ડ ન બને)
            await ensureSyncTransport();

            setStatus('⏳ IPO લિંક ક્લાઉડ પર સેવ થઈ રહી છે...', '#0284c7');
            let dbData = await fetchAdminDataFromCloud({ strictCloud: true });
            const isNewBeforeFetch = !currentEditingId && !dbData[ipoId];
            let existing = dbData[ipoId] || {};
            existing.id = ipoId;
            existing.name = companyName || existing.name || 'New IPO';
            existing.chittorgarhKey = rawVal;
            existing.type = formBasicType || existing.type || 'Mainboard';
            existing.isPublished = (isNewBeforeFetch && existing.isPublished === undefined) ? Boolean(document.getElementById('adm_isPublished')?.checked) : (existing.isPublished !== false);
            existing.awaitingNewIpoTelegram = Boolean((existing.awaitingNewIpoTelegram || isNewBeforeFetch) && !existing.newIpoPosterSent);
            if (isBasicLocked) {
                existing.logo = formBasicLogo;
                existing.about = formBasicAbout;
            } else {
                if (formBasicLogo) existing.logo = formBasicLogo;
                if (formBasicAbout) existing.about = formBasicAbout;
            }
            existing.manualBasicInfo = Boolean(document.getElementById('lock_manual_basic')?.checked);
            existing.manualCompanyContact = Boolean(document.getElementById('lock_manual_contact')?.checked);
            existing.manualLockAll = Boolean(document.getElementById('lock_manual_all')?.checked);
            existing.registrarUrl = currentAllotmentLink;
            dbData[ipoId] = existing;
            await saveAdminDataToCloud(dbData, {
                upsertMeta: { action: 'upsert', ipoId, ipoData: existing, deferNewIpoPoster: true }
            });

            const syncResult = await runUnifiedCloudSync({
                ipoId,
                chittorgarhUrl: rawVal,
                syncMode: 'single',
                onStatus: (msg) => setStatus(msg, '#0284c7')
            });
            populatedIpo = syncResult.ipo;
        }

        // ૩. ફોર્મ અને ટેબલ તાત્કાલિક અપડેટ કરો
        await editIpo(ipoId);
        updateLotCalculations();
        await loadAdminDashboard();

        const hasCoreData = hasCoreIpoData(populatedIpo);

        if (hasCoreData) {
            setStatus('✅ Chittorgarh પરથી તમામ ડેટા સફળતાપૂર્વક ફોર્મમાં ભરાઈ ગયો!', '#166534');
            alert(`🎉 Chittorgarh પરથી તમામ વિગતો સફળતાપૂર્વક ફોર્મમાં ભરાઈ ગઈ છે!\n\n✓ Name: ${populatedIpo.name}\n✓ Open Date: ${formatDateReadable(populatedIpo.openDate)}\n✓ Close Date: ${formatDateReadable(populatedIpo.closeDate)}\n✓ Price Band: ${populatedIpo.priceBand || '₹-'}\n✓ Lot Size: ${populatedIpo.lotSize || '-'}\n✓ Registrar: ${populatedIpo.regName || populatedIpo.registrarUrl || '-'}\n✓ Contact: ${populatedIpo.companyContactName || '-'}\n\nહવે તમે ફોર્મ ચકાસીને "Save & Publish" કરી શકો છો.`);
        } else if (!populatedIpo) {
            setStatus(`⚠️ Cloud Sync પૂર્ણ થયું, પરંતુ IPO "${ipoId}" ક્લાઉડ રેકોર્ડમાં મળ્યો નથી.`, '#dc2626');
            alert(`⚠️ Cloud Sync રન પૂર્ણ થયું, પરંતુ આ IPO (${ipoId}) ક્લાઉડ ડેટાબેઝમાં મળ્યો નથી.\n\nકૃપા કરીને Cloudflare Worker કોડ અપડેટ કરેલો છે કે નહીં અને ઇન્ટરનેટ કનેક્શન ચકાસીને ફરી પ્રયાસ કરો.`);
        } else {
            setStatus('⚠️ Sync પૂર્ણ થયું, પણ Chittorgarh પર હજુ તારીખ/પ્રાઈસ (TBE) ઉપલબ્ધ નથી અથવા URL ખોટી છે.', '#b45309');
            alert('⚠️ Cloud Sync સફળતાપૂર્વક પૂર્ણ થયું, પરંતુ આ IPO ની Chittorgarh લિંક પર હજુ તારીખો અને પ્રાઈસ બેન્ડ અપલોડ થયા નથી (અથવા URL ચકાસો).');
        }
    } catch (err) {
        console.error("Auto-fetch error:", err);
        setStatus(`❌ Error: ${err.message}`, '#dc2626');
        alert(`❌ Auto-Fetch નિષ્ફળ:\n${err.message}`);
    } finally {
        if (btn) btn.disabled = false;
        if (icon) icon.className = '';
        if (txt) txt.innerText = 'Auto-Fetch & Fill Form Now';
    }
};

// ==========================================
// સિંગલ IPO માટે તાત્કાલિક ૧-ક્લિક ઓન-ધ-સ્પોટ સિંક
// ==========================================
window.syncSingleIpo = async function(ipoId) {
    let dbData = await fetchAdminDataFromCloud({ strictCloud: true }).catch(() => fetchAdminDataFromCloud());
    let ipo = dbData[ipoId];
    if (!ipo) {
        // Fallback: જો લોકલસ્ટોરેજમાં હોય તો ક્લાઉડ પર સુરક્ષિત રીતે upsert કરી લો
        try {
            const local = JSON.parse(localStorage.getItem('live_ipo_master_cloud_data') || '{}');
            if (local[ipoId]) {
                let strictDb = await fetchAdminDataFromCloud({ strictCloud: true });
                ipo = local[ipoId];
                strictDb[ipoId] = ipo;
                dbData = strictDb;
                await saveAdminDataToCloud(dbData, {
                    upsertMeta: { action: 'upsert', ipoId, ipoData: ipo }
                });
            }
        } catch (pushErr) {
            alert(`❌ ક્લાઉડ સિંક પહેલા રેકોર્ડ સેવ થઈ શક્યો નથી:\n${pushErr.message}`);
            return;
        }
    }
    if (!ipo) {
        alert("⚠️ આ IPO નો રેકોર્ડ મળ્યો નથી.");
        return;
    }

    const key = ipo.chittorgarhKey || ipo.chittorgarh_key;
    if (!key) {
        alert(`⚠️ IPO "${ipo.name}" માં Chittorgarh URL/Key દાખલ કરેલ નથી.\n\nકૃપા કરીને '✏️ Edit' બટન પર ક્લિક કરીને Chittorgarh Link ઉમેરો.`);
        return;
    }

    const rowBtns = document.querySelectorAll(`button[onclick*="syncSingleIpo('${ipoId}')"]`);
    rowBtns.forEach(b => {
        b.innerHTML = '<span class="spin-anim" style="display:inline-block;">🔄</span>';
        b.title = 'Syncing live data...';
        b.disabled = true;
    });

    const badge = document.getElementById('syncStatusBadge');
    const setBadge = (text, bg = '#fef3c7', color = '#92400e') => {
        if (!badge) return;
        badge.style.display = 'inline-block';
        badge.innerText = text;
        badge.style.background = bg;
        badge.style.color = color;
    };

    try {
        setBadge(`⏳ "${ipo.name}" માટે Cloud Sync શરૂ થઈ રહ્યું છે...`);

        const syncResult = await runUnifiedCloudSync({
            ipoId,
            chittorgarhUrl: key,
            syncMode: 'single',
            onStatus: (msg) => {
                setBadge(`${msg} — ${ipo.name}`);
                const secMatch = msg.match(/\((\d+s)\)/);
                if (secMatch) {
                    rowBtns.forEach(b => { b.title = `Syncing (${secMatch[1]})...`; });
                }
            }
        });

        await loadAdminDashboard();

        const updatedIpo = syncResult.ipo;
        const hasCoreData = hasCoreIpoData(updatedIpo);

        if (hasCoreData) {
            setBadge('✅ Synced Successfully!', '#dcfce7', '#166534');
            alert(`🎉 IPO "${updatedIpo.name}" નો તમામ ડેટા Chittorgarh પરથી સફળતાપૂર્વક અપડેટ થઈ ગયો છે!\n\n✓ Open Date: ${formatDateReadable(updatedIpo.openDate)}\n✓ Close Date: ${formatDateReadable(updatedIpo.closeDate)}\n✓ Price Band: ${updatedIpo.priceBand || '₹-'}\n✓ Lot Size: ${updatedIpo.lotSize || '-'}\n✓ Registrar: ${updatedIpo.regName || updatedIpo.registrarUrl || '-'}\n✓ Contact: ${updatedIpo.companyContactName || '-'}\n✓ Financials & Valuations Synced!`);
        } else if (!updatedIpo) {
            setBadge('⚠️ Sync Done (Record Missing in Cloud)', '#fee2e2', '#991b1b');
            alert(`⚠️ IPO "${ipo.name}" (${ipoId}) માટે Cloud Sync પૂર્ણ થયું, પરંતુ ક્લાઉડ ડેટાબેઝમાં રેકોર્ડ મળ્યો નથી. કૃપા કરીને Cloudflare Worker અને JSONBin કનેક્શન ચકાસો.`);
        } else {
            setBadge('⚠️ Sync Done (Dates Pending on Source)', '#fef3c7', '#92400e');
            alert(`⚠️ IPO "${ipo.name}" માટે Cloud Sync પૂર્ણ થયું, પરંતુ Chittorgarh પેજ પર હજુ તારીખો કે પ્રાઈસ બેન્ડ જાહેર થયા નથી (અથવા URL ચકાસો).`);
        }
    } catch (err) {
        console.error("Single IPO sync error:", err);
        setBadge('❌ Sync Failed', '#fee2e2', '#991b1b');
        alert(`❌ Sync કરવામાં ક્ષતિ આવી:\n${err.message}`);
    } finally {
        rowBtns.forEach(b => {
            b.innerHTML = '⚡';
            b.title = 'Auto-Sync Data from Chittorgarh';
            b.disabled = false;
        });
        setTimeout(() => { if (badge) badge.style.display = 'none'; }, 6000);
    }
};

// ==========================================
// INSTANT AUTO-SYNC ENGINE (All IPOs)
// ==========================================
let isSyncInProgress = false;

async function triggerInstantSync(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (isSyncInProgress) {
        alert("⚠️ Auto-Sync પહેલાથી ચાલુ છે. કૃપા કરીને થોડીવાર રાહ જુઓ.");
        return;
    }

    const btn = document.getElementById('btnSyncNow');
    const syncText = document.getElementById('syncText');
    const syncIcon = document.getElementById('syncIcon');
    const badge = document.getElementById('syncStatusBadge');

    const setBadge = (text, bg = '#fef3c7', color = '#92400e') => {
        if (!badge) return;
        badge.style.display = 'inline-block';
        badge.innerText = text;
        badge.style.background = bg;
        badge.style.color = color;
    };

    isSyncInProgress = true;
    if (btn) btn.disabled = true;
    if (syncIcon) {
        syncIcon.innerHTML = '🔄';
        syncIcon.className = 'spin-anim';
    }
    if (syncText) syncText.innerText = 'Syncing...';

    try {
        await runUnifiedCloudSync({
            syncMode: 'ipos',
            onStatus: (msg) => setBadge(msg)
        });

        await loadAdminDashboard();
        setBadge('✅ All IPOs Synced Successfully!', '#dcfce7', '#166534');
        alert('🎉 Auto-Sync સફળ! Chittorgarh પરથી તમામ IPOs ની તારીખો, પ્રાઇસ બેન્ડ અને વિગતો ક્લાઉડ પરથી ઓન-ધ-સ્પોટ અપડેટ થઈ ગઈ છે.');
    } catch (err) {
        console.error("Auto-sync error:", err);
        setBadge('❌ Sync Failed', '#fee2e2', '#991b1b');
        alert(`❌ Auto-Sync નિષ્ફળ:\n${err.message}`);
    } finally {
        isSyncInProgress = false;
        if (btn) btn.disabled = false;
        if (syncIcon) {
            syncIcon.innerHTML = '⚡';
            syncIcon.className = '';
        }
        if (syncText) syncText.innerText = 'Auto-Sync Data Now';
        setTimeout(() => {
            if (badge) badge.style.display = 'none';
        }, 6000);
    }
}

// GitHub Personal Access Token (PAT) / Cloudflare Worker સ્ટેટસ સેટ કરવા માટેનું ફંક્શન
async function configureGithubToken(isFromSyncPrompt = false) {
    const wh = await checkSyncWorkerHealth(true);
    updateSyncTokenButtonUi();

    if (wh.hasToken) {
        if (wh.requiresPin && !isFromSyncPrompt) {
            const currentPin = getStoredAdminPin();
            const newPin = prompt(
                '☁️ Cloudflare Cloud Sync સક્રિય છે!\n\nઅહીં તમે સેવ કરેલો Admin Sync PIN બદલી કે દૂર કરી શકો છો (ખાલી રાખીને OK આપવાથી દૂર થશે):',
                currentPin
            );
            if (newPin === null) return true;
            if (newPin.trim()) {
                localStorage.setItem(SYNC_ADMIN_PIN_KEY, newPin.trim());
                alert('✅ Admin Sync PIN સેવ થઈ ગયો!');
            } else {
                localStorage.removeItem(SYNC_ADMIN_PIN_KEY);
                alert('ℹ️ Admin Sync PIN દૂર કર્યો છે.');
            }
            return true;
        }
        if (!isFromSyncPrompt) {
            const wantLocal = confirm(
                '☁️ Cloudflare Cloud Sync પહેલેથી જ સક્રિય છે!\n\nહવે કોઈ પણ બ્રાઉઝર કે ફોનમાં અલગથી GitHub Token નાખવાની જરૂર નથી.\n\nશું તમારે તેમ છતાં વધારાનો બેકઅપ Local GitHub Token સેટ કરવો છે? (સામાન્ય રીતે Cancel દબાવો)'
            );
            if (!wantLocal) return true;
        }
    }

    const current = getStoredGithubToken();
    const intro = isFromSyncPrompt
        ? (wh.reachable
            ? '⚠️ Cloudflare Worker માં GITHUB_PAT Secret હજુ સેટ થયેલ નથી.\nઅત્યારે ચલાવવા માટે GitHub Token અહીં પેસ્ટ કરો (અથવા Cloudflare Settings માં GITHUB_PAT મૂકો):\n\n'
            : '⚠️ Live Auto-Sync ચલાવવા માટે GitHub Token જરૂરી છે (ફક્ત ૧ વખત આ બ્રાઉઝરમાં સેટ કરવો પડશે):\n\n')
        : '🔑 GitHub Personal Access Token (PAT) સેટિંગ્સ:\n\n';
    const guide =
        intro +
        'કેવી રીતે બનાવવો?\n' +
        '1) GitHub -> Settings -> Developer settings -> Personal access tokens -> Tokens (classic)\n' +
        '2) "Generate new token (classic)" પર ક્લિક કરી [repo] અને [workflow] બંને ટીક કરો\n' +
        '3) મળેલો ટોકન (ghp_...) નીચે પેસ્ટ કરીને OK આપો.\n\n' +
        'લોકલ ટોકન દૂર કરવા માટે ખાલી રાખીને OK આપો:';

    const input = prompt(guide, current);
    if (input === null) return false;

    const clean = input.trim();
    if (!clean) {
        localStorage.removeItem(GH_TOKEN_STORAGE_KEY);
        updateSyncTokenButtonUi(false);
        alert('ℹ️ લોકલ GitHub Token દૂર કર્યો છે.');
        return false;
    }

    const check = await validateGithubToken(clean);
    if (!check.valid) {
        updateSyncTokenButtonUi(Boolean(current));
        alert(`❌ Token વેરિફિકેશન નિષ્ફળ (સેવ કરેલ નથી):\n\n${check.message}`);
        return false;
    }

    localStorage.setItem(GH_TOKEN_STORAGE_KEY, clean);
    updateSyncTokenButtonUi(true);
    if (!isFromSyncPrompt) {
        alert('✅ GitHub Token વેરિફાઈ અને સેવ થઈ ગયો છે!\nહવે ત્રણેય Auto-Sync બટન સીધા કામ કરશે.');
    }
    return true;
}
window.configureGithubToken = configureGithubToken;

// ફોર્મ સેવ કર્યા પછી તરત જ ઓટો-સિંક કરવા માટેનું ફંક્શન
window.saveAndSyncIpo = async function(event) {
    if (event) event.preventDefault();
    const manageForm = document.getElementById('manageIpoForm');
    if (!manageForm) return;

    if (!manageForm.checkValidity()) {
        manageForm.reportValidity();
        return;
    }

    if (typeof window.saveCurrentFormToCloud !== 'function') {
        alert('⚠️ Form save helper લોડ થઈ રહ્યું છે — કૃપા કરીને Page Refresh કરો.');
        return;
    }

    const savedId = await window.saveCurrentFormToCloud({ silent: true, closeDrawer: true, deferNewIpoPoster: true });
    if (savedId) {
        const shouldSendNewPoster = window.__lastSavedBrandNewIpoId === savedId;
        window.__lastSavedBrandNewIpoId = '';
        await window.syncSingleIpo(savedId);
        if (shouldSendNewPoster) {
            await triggerNewIpoPosterDispatch(savedId).catch(() => false);
        }
    }
};