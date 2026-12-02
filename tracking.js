// =====================================================
// KONFIGURASI API SPREADSHEET
// =====================================================
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwtjtASgz_Pr-dY0woFBXYzHSGxk0-PHGmD4QpNgPT6zdsg8rJy-YLKx5EVflQvJ2gx4Q/exec';

// =====================================================
// STATE
// =====================================================
let rawOrders = [];
let enrichedOrders = [];
let filteredOrders = [];
let prByPoMap = {};
let periodList = [];
let selectedOrderKey = null;

let statusFilter = 'all'; // 'all' | 'transit' | 'overdue' | 'delivered'
let periodFilter = 'all';
let sortOrder = 'priority';
let scopeFilter = 'all'; // 'all' | 'mine'
let searchQuery = '';
let hasInitialUrlPo = false;

let currentPin = '';
let currentUserName = '';
let currentPage = 1;
const PAGE_SIZE = 20;

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// =====================================================
// INIT
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
    initSessionInfo();
    initSearchInput();
    checkUrlQueryParams();
    loadTrackingData(false);
});

function initSessionInfo() {
    currentPin = sessionStorage.getItem('ethos_pin') || localStorage.getItem('ethos_pin') || '';
    currentUserName = sessionStorage.getItem('ethos_nama') || localStorage.getItem('ethos_nama') || '';

    const isAdmin = currentPin === '9999' || currentPin === 'admin';
    const isKatalog = currentPin === '8899';
    const isLegal = currentPin === '1282';

    const navDash = document.getElementById('navLinkDashboard');
    const navKontrak = document.getElementById('navLinkKontrak');
    const navKatalog = document.getElementById('navLinkKatalog');
    const navPenilaianText = document.getElementById('navPenilaianText');
    const userBadge = document.getElementById('headerUserBadge');
    const scopeWrap = document.getElementById('scopeToggleWrap');

    if (currentPin) {
        if (userBadge) {
            userBadge.textContent = `👤 ${currentUserName || 'User'} (${currentPin})`;
            userBadge.style.display = 'inline-flex';
        }
        if (navPenilaianText) navPenilaianText.textContent = 'Penilaian';
        if (isAdmin) {
            if (navDash) navDash.style.display = 'inline-flex';
            if (navKontrak) navKontrak.style.display = 'inline-flex';
            if (navKatalog) navKatalog.style.display = 'inline-flex';
        } else if (isKatalog) {
            if (navKatalog) navKatalog.style.display = 'inline-flex';
        } else if (isLegal) {
            if (navKontrak) navKontrak.style.display = 'inline-flex';
        } else {
            if (scopeWrap) scopeWrap.style.display = 'inline-flex';
            scopeFilter = 'mine';
        }
    } else if (navPenilaianText) {
        navPenilaianText.textContent = 'Login Penilai';
    }
    updateScopeButtonsUi();
}

function checkUrlQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const poParam = params.get('po') || params.get('q') || params.get('vendor');
    if (poParam) {
        hasInitialUrlPo = true;
        searchQuery = poParam.trim();
        const input = document.getElementById('trackingSearchInput');
        if (input) input.value = searchQuery;
        const clearBtn = document.getElementById('clearSearchBtn');
        if (clearBtn) clearBtn.style.display = 'block';
    }
}

function initSearchInput() {
    const input = document.getElementById('trackingSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (!input) return;

    input.addEventListener('input', () => {
        searchQuery = input.value.trim();
        if (clearBtn) clearBtn.style.display = searchQuery ? 'block' : 'none';
        currentPage = 1;
        applyFiltersAndRender();
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (filteredOrders.length > 0) {
                selectOrderForTracking(filteredOrders[0]._key, true);
            } else {
                showToast('Tidak ditemukan PO yang sesuai pencarian.');
            }
        }
    });
}

function clearTrackingSearch() {
    const input = document.getElementById('trackingSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (input) {
        input.value = '';
        input.focus();
    }
    if (clearBtn) clearBtn.style.display = 'none';
    searchQuery = '';
    currentPage = 1;
    applyFiltersAndRender();
}

// =====================================================
// FETCH DATA FROM SPREADSHEET
// =====================================================
async function loadTrackingData(isManualRefresh) {
    const syncStatusEl = document.getElementById('liveSyncStatus');
    const syncIcon = document.getElementById('syncIcon');
    if (syncIcon) syncIcon.classList.add('animate-spin');
    if (syncStatusEl) syncStatusEl.textContent = 'Menyinkronkan data...';

    try {
        const url = currentPin
            ? `${SCRIPT_URL}?pin=${encodeURIComponent(currentPin)}`
            : SCRIPT_URL;
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();

        if (data.status === 'error' && currentPin) {
            const fallbackResp = await fetch(SCRIPT_URL);
            const fallbackData = await fallbackResp.json();
            hydrateTrackingData(fallbackData);
        } else {
            hydrateTrackingData(data);
        }

        if (syncStatusEl) {
            const now = new Date();
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');
            syncStatusEl.textContent = `PT Etos Kreatif Indonesia · Update ${hh}:${mm}`;
        }
        if (isManualRefresh) showToast('Data PO terbaru berhasil dimuat.');
    } catch (err) {
        console.error('Gagal memuat data tracking PO:', err);
        if (syncStatusEl) syncStatusEl.textContent = 'Gagal memuat data';
        const tbody = document.getElementById('trackingTableBody');
        if (tbody && enrichedOrders.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="py-10 text-center text-rose-500 font-semibold">
                        ⚠️ Gagal memuat data PO dari Google Spreadsheet.<br>
                        <button onclick="loadTrackingData(true)" class="mt-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer">Coba Lagi</button>
                    </td>
                </tr>`;
        }
    } finally {
        if (syncIcon) syncIcon.classList.remove('animate-spin');
    }
}

function hydrateTrackingData(data) {
    prByPoMap = {};
    if (Array.isArray(data.prList)) {
        data.prList.forEach(pr => {
            if (pr.noPo) prByPoMap[normalizeKey(pr.noPo)] = pr;
        });
    }

    let collected = [];
    if (Array.isArray(data.allRawOrders) && data.allRawOrders.length > 0) {
        collected = data.allRawOrders.slice();
    } else if (data.periods) {
        for (const pKey in data.periods) {
            const pObj = data.periods[pKey];
            if (pObj && Array.isArray(pObj.rawOrders)) {
                pObj.rawOrders.forEach(o => {
                    collected.push({ ...o, periode: o.periode || pObj.label || pKey });
                });
            }
        }
    }

    rawOrders = collected;

    if (scopeFilter === 'mine' && currentPin && currentPin !== '9999' && currentPin !== 'admin') {
        const hasMyPo = rawOrders.some(o => isOrderForCurrentUser(o));
        if (!hasMyPo) scopeFilter = 'all';
        updateScopeButtonsUi();
    }

    enrichedOrders = rawOrders.map((o, idx) => enrichOrderForTracking(o, idx));

    const pSet = new Set();
    if (Array.isArray(data.periodList)) {
        data.periodList.forEach(p => { if (p) pSet.add(p); });
    }
    enrichedOrders.forEach(o => { if (o.periode) pSet.add(o.periode); });
    periodList = Array.from(pSet);
    populatePeriodDropdown();

    applyFiltersAndRender();

    // Hanya buka panel detail otomatis bila dibuka lewat parameter ?po=...
    if (hasInitialUrlPo && filteredOrders.length > 0) {
        selectOrderForTracking(filteredOrders[0]._key, false);
        hasInitialUrlPo = false;
    }
}

function populatePeriodDropdown() {
    const sel = document.getElementById('periodFilterSelect');
    if (!sel) return;
    const prev = periodFilter;
    sel.innerHTML = `<option value="all">📅 Semua Periode</option>` +
        periodList.map(p => `<option value="${esc(p)}">📅 ${esc(p)}</option>`).join('');
    sel.value = periodList.includes(prev) ? prev : 'all';
    periodFilter = sel.value;
}

// =====================================================
// TRACKING LOGIC & DATE HELPERS
// =====================================================
function normalizeKey(str) {
    return (str || '').toString().trim().toLowerCase().replace(/\s+/g, '');
}

function parseDateSafe(val) {
    if (!val) return null;
    const s = val.toString().trim();
    if (!s || s === '-' || s.toLowerCase().includes('belum')) return null;

    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) {
        const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
        return isNaN(d.getTime()) ? null : d;
    }
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
        const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
        return isNaN(d.getTime()) ? null : d;
    }

    const parsed = new Date(s);
    if (isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);
    return parsed;
}

function formatDateId(val) {
    if (!val || val === '-' || val === 'Belum Diterima') return val || '-';
    const d = parseDateSafe(val);
    if (!d) return val.toString();
    return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function extractOrderDateFallback(order) {
    if (order.orderDate && order.orderDate !== '-') return order.orderDate;
    if (order.poNum) {
        const m = order.poNum.toString().match(/(20\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
        if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    }
    return '-';
}

function enrichOrderForTracking(order, index) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const effStr = (order.effectiveDate || '').toString().trim();
    const isDelivered = Boolean(effStr && effStr !== '-' && !effStr.toLowerCase().includes('belum'));
    const expDateObj = parseDateSafe(order.expectedDate);
    const effDateObj = isDelivered ? parseDateSafe(effStr) : null;
    const orderDateStr = extractOrderDateFallback(order);
    const shippedStr = (order.shippedDate && order.shippedDate !== '-') ? order.shippedDate : '';
    const trackingStatusRaw = (order.trackingStatus || '').toString().trim();
    const trackingNo = (order.trackingNo || '').toString().trim();

    let state = 'transit';
    let progressPct = 70;
    let currentStep = 3; // 1=PO Dibuat, 2=Diproses Vendor, 3=Dalam Pengiriman, 4=Diterima
    let statusLabel = 'Dalam Pengiriman';
    let badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
    let barColor = '#0284c7';
    let countdownText = '-';
    let countdownClass = 'bg-slate-100 text-slate-600 border-slate-200';
    let delayDays = 0;
    let remainingDays = null;

    if (isDelivered) {
        currentStep = 4;
        progressPct = 100;
        if (expDateObj && effDateObj) {
            delayDays = Math.round((effDateObj - expDateObj) / 86400000);
        }
        if (delayDays > 0 || (order.status || '').toLowerCase().includes('terlambat')) {
            state = 'delivered-late';
            statusLabel = delayDays > 0 ? `Diterima Terlambat (+${delayDays}h)` : 'Diterima Terlambat';
            badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
            barColor = '#d97706';
            countdownText = delayDays > 0 ? `Telat ${delayDays}h` : 'Terlambat';
            countdownClass = 'bg-amber-50 text-amber-700 border-amber-200';
        } else {
            state = 'delivered-ontime';
            statusLabel = 'Diterima Tepat Waktu';
            badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            barColor = '#10b981';
            countdownText = 'Tepat Waktu';
            countdownClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
    } else if (expDateObj) {
        const diffToExp = Math.round((expDateObj - today) / 86400000);
        if (diffToExp < 0) {
            state = 'overdue';
            delayDays = Math.abs(diffToExp);
            currentStep = 3;
            progressPct = 75;
            statusLabel = `Terlambat ${delayDays} Hari`;
            badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
            barColor = '#e11d48';
            countdownText = `Lewat ${delayDays} hari`;
            countdownClass = 'bg-rose-50 text-rose-700 border-rose-200 font-bold';
        } else {
            state = 'transit';
            remainingDays = diffToExp;
            const hasShippedSignal = Boolean(shippedStr || trackingNo || trackingStatusRaw.toLowerCase().includes('kirim'));
            currentStep = hasShippedSignal ? 3 : 2;
            progressPct = hasShippedSignal ? 75 : 50;
            statusLabel = hasShippedSignal ? 'Dalam Pengiriman' : 'Diproses Vendor';
            badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
            barColor = '#0284c7';
            if (diffToExp === 0) {
                countdownText = 'Tiba Hari Ini';
                countdownClass = 'bg-amber-50 text-amber-800 border-amber-200 font-bold';
            } else {
                countdownText = `H-${diffToExp} hari`;
                countdownClass = diffToExp <= 3
                    ? 'bg-amber-50 text-amber-700 border-amber-200 font-bold'
                    : 'bg-sky-50 text-sky-700 border-sky-200';
            }
        }
    } else {
        state = 'transit';
        currentStep = (shippedStr || trackingNo) ? 3 : 2;
        progressPct = (shippedStr || trackingNo) ? 70 : 45;
        statusLabel = trackingStatusRaw || 'Dalam Proses';
        badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
        barColor = '#64748b';
        countdownText = 'Belum ada estimasi';
        countdownClass = 'bg-slate-100 text-slate-500 border-slate-200';
    }

    const linkedPr = prByPoMap[normalizeKey(order.poNum)] || null;

    return {
        ...order,
        _key: `${order.poNum || 'PO'}__${order.periode || ''}__${index}`,
        _orderDateStr: orderDateStr,
        _shippedStr: shippedStr,
        _isDelivered: isDelivered,
        _state: state,
        _progressPct: progressPct,
        _currentStep: currentStep,
        _statusLabel: statusLabel,
        _badgeClass: badgeClass,
        _barColor: barColor,
        _countdownText: countdownText,
        _countdownClass: countdownClass,
        _delayDays: delayDays,
        _remainingDays: remainingDays,
        _expDateObj: expDateObj,
        _effDateObj: effDateObj,
        _linkedPr: linkedPr
    };
}

function isOrderForCurrentUser(order) {
    if (!currentPin || currentPin === '9999' || currentPin === 'admin') return true;
    const pinNorm = currentPin.toLowerCase().trim();
    const namaNorm = (currentUserName || '').toLowerCase().trim();
    const pRaw = (order.penilai || '').toString().toLowerCase();
    if (!pRaw) return false;
    const tokens = pRaw.split(/[,;\/\n]+/).map(t => t.trim());
    return tokens.some(tok => {
        if (!tok) return false;
        if (tok === pinNorm) return true;
        if (namaNorm && tok === namaNorm) return true;
        if (pinNorm.length >= 3 && tok.indexOf(pinNorm) !== -1) return true;
        return false;
    });
}

// =====================================================
// FILTERING, SORTING & RENDER
// =====================================================
function setScopeFilter(scope) {
    scopeFilter = scope;
    updateScopeButtonsUi();
    currentPage = 1;
    applyFiltersAndRender();
}

function updateScopeButtonsUi() {
    const btnMine = document.getElementById('btnScopeMine');
    const btnAll = document.getElementById('btnScopeAll');
    const noteEl = document.getElementById('assessorScopeNote');
    if (!btnMine || !btnAll) return;

    if (scopeFilter === 'mine') {
        btnMine.className = 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-white text-blue-700 shadow-2xs transition cursor-pointer';
        btnAll.className = 'px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer';
        if (noteEl) noteEl.textContent = `PO milik ${currentUserName || currentPin}`;
    } else {
        btnAll.className = 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-white text-blue-700 shadow-2xs transition cursor-pointer';
        btnMine.className = 'px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer';
        if (noteEl) noteEl.textContent = '';
    }
}

function setStatusFilter(status) {
    statusFilter = status;
    document.querySelectorAll('.filter-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.status === status);
    });
    currentPage = 1;
    applyFiltersAndRender();
}

function onFilterChange() {
    const pSel = document.getElementById('periodFilterSelect');
    const sSel = document.getElementById('sortOrderSelect');
    if (pSel) periodFilter = pSel.value;
    if (sSel) sortOrder = sSel.value;
    currentPage = 1;
    applyFiltersAndRender();
}

function applyFiltersAndRender() {
    let baseList = enrichedOrders.filter(o => {
        if (!searchQuery && scopeFilter === 'mine' && !isOrderForCurrentUser(o)) return false;
        if (periodFilter !== 'all' && o.periode !== periodFilter) return false;
        return true;
    });

    setText('chipCountAll', baseList.length);
    setText('chipCountTransit', baseList.filter(o => o._state === 'transit').length);
    setText('chipCountOverdue', baseList.filter(o => o._state === 'overdue').length);
    setText('chipCountDelivered', baseList.filter(o => o._isDelivered).length);

    let list = baseList.filter(o => {
        if (statusFilter === 'transit') return o._state === 'transit';
        if (statusFilter === 'overdue') return o._state === 'overdue';
        if (statusFilter === 'delivered') return o._isDelivered;
        return true;
    });

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        list = list.filter(o => {
            return (o.poNum || '').toLowerCase().includes(q) ||
                   (o.product || '').toLowerCase().includes(q) ||
                   (o.vendor || '').toLowerCase().includes(q) ||
                   (o.trackingNo || '').toLowerCase().includes(q) ||
                   (o.penilai || '').toLowerCase().includes(q);
        });
    }

    list.sort((a, b) => {
        if (sortOrder === 'priority') {
            const rank = s => s === 'overdue' ? 0 : (s === 'transit' ? 1 : (s === 'delivered-late' ? 2 : 3));
            const rA = rank(a._state), rB = rank(b._state);
            if (rA !== rB) return rA - rB;
            if (a._state === 'overdue') return b._delayDays - a._delayDays;
            if (a._state === 'transit') return (a._remainingDays ?? 9999) - (b._remainingDays ?? 9999);
            return (b._effDateObj ? b._effDateObj.getTime() : 0) - (a._effDateObj ? a._effDateObj.getTime() : 0);
        }
        if (sortOrder === 'expected-asc') {
            const tA = a._expDateObj ? a._expDateObj.getTime() : Number.MAX_SAFE_INTEGER;
            const tB = b._expDateObj ? b._expDateObj.getTime() : Number.MAX_SAFE_INTEGER;
            return tA - tB;
        }
        if (sortOrder === 'latest') {
            return (b.periode || '').localeCompare(a.periode || '');
        }
        return (a.poNum || '').localeCompare(b.poNum || '');
    });

    filteredOrders = list;
    renderOrdersTable();
}

function renderOrdersTable() {
    const tbody = document.getElementById('trackingTableBody');
    const pageInfo = document.getElementById('paginationInfo');
    if (!tbody) return;

    const total = filteredOrders.length;

    if (total === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="py-10 text-center text-slate-400">
                    <div class="text-2xl mb-1">📭</div>
                    <div class="text-xs font-bold text-slate-700">Tidak ada pesanan PO yang cocok</div>
                    ${searchQuery || statusFilter !== 'all' || periodFilter !== 'all'
                        ? `<button onclick="resetAllFilters()" class="mt-2 px-3 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100 cursor-pointer">Reset Filter</button>`
                        : ''}
                </td>
            </tr>`;
        if (pageInfo) pageInfo.textContent = 'Menampilkan 0 data';
        renderPagination(0);
        return;
    }

    const totalPages = Math.ceil(total / PAGE_SIZE);
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filteredOrders.slice(startIdx, startIdx + PAGE_SIZE);

    tbody.innerHTML = pageItems.map(o => {
        const isSelected = o._key === selectedOrderKey;
        const rowBg = isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50';

        return `
        <tr onclick="selectOrderForTracking('${escAttr(o._key)}', true)" class="${rowBg} cursor-pointer transition">
            <td class="py-2.5 px-3.5 align-top whitespace-nowrap">
                <div class="font-mono font-bold text-blue-700 text-xs">${esc(o.poNum || '-')}</div>
                <div class="text-[10.5px] text-slate-400 mt-0.5">${esc(o.periode || '-')}</div>
            </td>
            <td class="py-2.5 px-3.5 align-top max-w-[280px]">
                <div class="font-semibold text-slate-900 text-xs leading-snug line-clamp-2" title="${esc(o.product)}">${esc(o.product || '-')}</div>
                <div class="text-[11px] text-slate-500 mt-0.5 truncate" title="${esc(o.vendor)}">${esc(o.vendor || '-')}</div>
            </td>
            <td class="py-2.5 px-3.5 align-top whitespace-nowrap min-w-[175px]">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${o._badgeClass}">
                        ${esc(o._statusLabel)}
                    </span>
                    <span class="text-[10px] font-mono text-slate-400">${o._progressPct}%</span>
                </div>
                <div class="w-full max-w-[165px] h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full rounded-full" style="width:${o._progressPct}%; background:${o._barColor};"></div>
                </div>
            </td>
            <td class="py-2.5 px-3.5 align-top whitespace-nowrap">
                <div class="font-medium text-slate-800 text-xs">${esc(formatDateId(o.expectedDate))}</div>
                <span class="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] border ${o._countdownClass}">
                    ${esc(o._countdownText)}
                </span>
            </td>
            <td class="py-2.5 px-3.5 align-top whitespace-nowrap">
                ${o._isDelivered
                    ? `<span class="font-semibold text-emerald-700 text-xs">${esc(formatDateId(o.effectiveDate))}</span>`
                    : `<span class="text-slate-400 text-[11px]">Belum Diterima</span>`
                }
            </td>
            <td class="py-2.5 px-3.5 align-top text-center whitespace-nowrap">
                <button onclick="event.stopPropagation(); selectOrderForTracking('${escAttr(o._key)}', true)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700'} transition cursor-pointer">
                    ${isSelected ? 'Terbuka' : 'Lacak'}
                </button>
            </td>
        </tr>`;
    }).join('');

    if (pageInfo) {
        pageInfo.textContent = `Menampilkan ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, total)} dari ${total} PO`;
    }
    renderPagination(totalPages);
}

function renderPagination(totalPages) {
    const container = document.getElementById('paginationControls');
    if (!container) return;
    if (totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    let html = `<button class="page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="goToPage(${currentPage - 1})">‹</button>`;
    const startP = Math.max(1, currentPage - 2);
    const endP = Math.min(totalPages, currentPage + 2);
    for (let p = startP; p <= endP; p++) {
        html += `<button class="page-btn ${p === currentPage ? 'active' : ''}" onclick="goToPage(${p})">${p}</button>`;
    }
    html += `<button class="page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="goToPage(${currentPage + 1})">›</button>`;
    container.innerHTML = html;
}

function goToPage(p) {
    currentPage = p;
    renderOrdersTable();
}

function resetAllFilters() {
    searchQuery = '';
    statusFilter = 'all';
    periodFilter = 'all';
    const input = document.getElementById('trackingSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    const pSel = document.getElementById('periodFilterSelect');
    if (input) input.value = '';
    if (clearBtn) clearBtn.style.display = 'none';
    if (pSel) pSel.value = 'all';
    document.querySelectorAll('.filter-chip').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.status === 'all');
    });
    currentPage = 1;
    applyFiltersAndRender();
}

// =====================================================
// PANEL DETAIL TRACKING (RINGKAS 4 LANGKAH)
// =====================================================
function selectOrderForTracking(orderKey, shouldScroll) {
    const order = enrichedOrders.find(o => o._key === orderKey);
    if (!order) return;

    selectedOrderKey = orderKey;
    const section = document.getElementById('trackingDetailSection');
    if (section) section.style.display = 'block';

    const badgeEl = document.getElementById('detailStatusBadge');
    if (badgeEl) {
        badgeEl.className = `inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${order._badgeClass}`;
        const icon = order._isDelivered ? '✅' : (order._state === 'overdue' ? '🚨' : '🚚');
        badgeEl.textContent = `${icon} ${order._statusLabel}`;
    }

    setText('detailPeriodBadge', order.periode || '-');
    setText('detailPoNum', order.poNum || '-');
    setText('detailProduct', order.product || 'Pengadaan Barang/Jasa');
    setText('detailVendor', order.vendor || '-');

    const prWrap = document.getElementById('detailPrWrap');
    if (prWrap) {
        if (order._linkedPr) {
            prWrap.style.display = 'inline';
            setText('detailPrInfo', `${order._linkedPr.noPr} (${order._linkedPr.pemohon || '-'})`);
        } else {
            prWrap.style.display = 'none';
        }
    }

    const penilaiWrap = document.getElementById('detailPenilaiWrap');
    if (penilaiWrap) {
        if (order.penilai) {
            penilaiWrap.style.display = 'inline';
            setText('detailPenilai', order.penilai);
        } else {
            penilaiWrap.style.display = 'none';
        }
    }

    renderTrackingStepper(order);
    renderTrackingSummaryLine(order);
    renderOrdersTable();

    if (shouldScroll && section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function closeTrackingDetail() {
    selectedOrderKey = null;
    const section = document.getElementById('trackingDetailSection');
    if (section) section.style.display = 'none';
    renderOrdersTable();
}

function renderTrackingStepper(order) {
    const container = document.getElementById('detailStepperContainer');
    if (!container) return;

    const steps = [
        {
            step: 1,
            icon: '📄',
            title: 'PO Dibuat',
            date: order._orderDateStr !== '-' ? formatDateId(order._orderDateStr) : (order.periode || '-')
        },
        {
            step: 2,
            icon: '🏭',
            title: 'Diproses Vendor',
            date: order._shippedStr ? `Kirim ${formatDateId(order._shippedStr)}` : (order._currentStep >= 2 ? 'Aktif' : '-')
        },
        {
            step: 3,
            icon: '🚚',
            title: order._state === 'overdue' ? 'Pengiriman Terlambat' : 'Estimasi Tiba',
            date: order.expectedDate !== '-' ? formatDateId(order.expectedDate) : '-'
        },
        {
            step: 4,
            icon: '📦',
            title: 'Barang Diterima',
            date: order._isDelivered ? formatDateId(order.effectiveDate) : 'Belum Diterima'
        }
    ];

    container.innerHTML = steps.map((st, idx) => {
        const isDone = order._isDelivered ? true : st.step < order._currentStep;
        const isCurrent = !order._isDelivered && st.step === order._currentStep;
        const isLast = idx === steps.length - 1;

        let circleClass = 'bg-white border-2 border-slate-200 text-slate-400';
        let titleClass = 'text-slate-400';
        let lineColor = '#e2e8f0';

        if (isDone) {
            circleClass = 'bg-emerald-500 border-2 border-emerald-500 text-white';
            titleClass = 'text-slate-900';
            lineColor = '#10b981';
        } else if (isCurrent) {
            if (order._state === 'overdue') {
                circleClass = 'bg-rose-500 border-4 border-rose-100 text-white';
                titleClass = 'text-rose-700';
            } else {
                circleClass = 'bg-blue-600 border-4 border-blue-100 text-white';
                titleClass = 'text-blue-700';
            }
        }

        return `
        <div class="flex-1 flex flex-col items-center text-center relative px-1">
            ${!isLast ? `<div class="absolute top-4 left-1/2 w-full h-1 -z-0 rounded-full" style="background:${lineColor};"></div>` : ''}
            <div class="relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${circleClass}">
                ${isDone ? '✓' : st.icon}
            </div>
            <div class="mt-1.5 text-[11px] font-bold ${titleClass}">${esc(st.title)}</div>
            <div class="text-[10.5px] font-medium mt-0.5 ${isCurrent && order._state === 'overdue' ? 'text-rose-600' : 'text-slate-500'}">${esc(st.date)}</div>
        </div>`;
    }).join('');
}

function renderTrackingSummaryLine(order) {
    const el = document.getElementById('detailSummaryLine');
    if (!el) return;

    const parts = [];
    if (order._state === 'overdue') {
        parts.push(`<span class="text-rose-600 font-semibold">⚠️ Melewati estimasi kedatangan (${order._delayDays} hari). Perlu follow-up ke vendor.</span>`);
    } else if (order._state === 'transit' && order._remainingDays !== null) {
        parts.push(`<span class="text-sky-700 font-semibold">${order._remainingDays === 0 ? '📍 Dijadwalkan tiba hari ini.' : `⏳ Estimasi tiba dalam ${order._remainingDays} hari lagi.`}</span>`);
    } else if (order._state === 'delivered-ontime') {
        parts.push(`<span class="text-emerald-700 font-semibold">🎉 Barang diterima tepat waktu pada ${formatDateId(order.effectiveDate)}.</span>`);
    } else if (order._state === 'delivered-late') {
        parts.push(`<span class="text-amber-700 font-semibold">🟠 Barang diterima pada ${formatDateId(order.effectiveDate)} (selisih +${order._delayDays} hari dari estimasi).</span>`);
    }

    if (order.trackingNo) parts.push(`<span class="font-mono text-slate-600">Resi: <strong>${esc(order.trackingNo)}</strong></span>`);
    if (order.notes) parts.push(`<span class="text-slate-600">Catatan: ${esc(order.notes)}</span>`);

    el.innerHTML = parts.join('') || '<span class="text-slate-400">Status pengadaan tercatat di spreadsheet.</span>';
}

// =====================================================
// CLIPBOARD & HELPERS
// =====================================================
function copySelectedPoNumber() {
    const order = enrichedOrders.find(o => o._key === selectedOrderKey);
    if (!order) return;
    copyTextToClipboard(order.poNum, `Nomor PO "${order.poNum}" disalin.`);
}

function copyFollowUpMessage() {
    const order = enrichedOrders.find(o => o._key === selectedOrderKey);
    if (!order) return;

    const statusInfo = order._isDelivered
        ? `telah diterima pada ${formatDateId(order.effectiveDate)}`
        : (order._state === 'overdue'
            ? `sudah melewati estimasi kedatangan (${formatDateId(order.expectedDate)}, terlambat ${order._delayDays} hari) dan belum diterima`
            : `memiliki estimasi kedatangan pada ${formatDateId(order.expectedDate)}`);

    const msg = `Halo Tim ${order.vendor},\n\nKami dari PT Etos Kreatif Indonesia ingin menanyakan update pengiriman untuk:\n- No. PO: ${order.poNum}\n- Item/Jasa: ${order.product}\n- Status saat ini: ${statusInfo}\n\nMohon informasinya mengenai posisi barang / nomor resi pengiriman terbaru. Terima kasih.`;
    copyTextToClipboard(msg, 'Template pesan follow-up WhatsApp berhasil disalin!');
}

function copyTextToClipboard(text, toastMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(toastMsg)).catch(() => fallbackCopy(text, toastMsg));
    } else {
        fallbackCopy(text, toastMsg);
    }
}

function fallbackCopy(text, toastMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(toastMsg);
}

function showToast(msg) {
    const box = document.getElementById('toastBox');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s ease';
        setTimeout(() => el.remove(), 250);
    }, 2500);
}

function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

function esc(str) {
    if (str === undefined || str === null) return '';
    return str.toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escAttr(str) {
    return esc(str).replace(/'/g, '&#39;');
}
