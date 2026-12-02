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

let statusFilter = 'all'; // 'all' | 'transit' | 'overdue' | 'delivered' | 'delivered-late'
let periodFilter = 'all';
let sortOrder = 'priority';
let scopeFilter = 'all'; // 'all' | 'mine'
let searchQuery = '';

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
        if (navPenilaianText) {
            navPenilaianText.textContent = 'Penilaian';
        }
        if (isAdmin) {
            if (navDash) navDash.style.display = 'inline-flex';
            if (navKontrak) navKontrak.style.display = 'inline-flex';
            if (navKatalog) navKatalog.style.display = 'inline-flex';
        } else if (isKatalog) {
            if (navKatalog) navKatalog.style.display = 'inline-flex';
        } else if (isLegal) {
            if (navKontrak) navKontrak.style.display = 'inline-flex';
        } else {
            // Penilai biasa: sediakan toggle "PO Saya" vs "Semua PO"
            if (scopeWrap) scopeWrap.style.display = 'inline-flex';
            scopeFilter = 'mine';
        }
    } else {
        if (navPenilaianText) {
            navPenilaianText.textContent = 'Login Penilai';
        }
    }
    updateScopeButtonsUi();
}

function checkUrlQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const poParam = params.get('po') || params.get('q') || params.get('vendor');
    if (poParam) {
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
            focusBestMatchOrder();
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

function quickSearchExample(text) {
    const input = document.getElementById('trackingSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (input) {
        input.value = text;
        input.focus();
    }
    if (clearBtn) clearBtn.style.display = 'block';
    searchQuery = text;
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
    if (syncStatusEl) syncStatusEl.textContent = 'Menyinkronkan data PO terbaru...';

    try {
        const url = currentPin
            ? `${SCRIPT_URL}?pin=${encodeURIComponent(currentPin)}`
            : SCRIPT_URL;
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();

        if (data.status === 'error' && currentPin) {
            // Jika PIN di storage tidak valid lagi, fallback muat data publik PO tanpa PIN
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
            syncStatusEl.textContent = `Tersinkronisasi pukul ${hh}:${mm}`;
        }
        if (isManualRefresh) {
            showToast('Data kedatangan PO berhasil diperbarui dari Spreadsheet.');
        }
    } catch (err) {
        console.error('Gagal memuat data tracking PO:', err);
        if (syncStatusEl) syncStatusEl.textContent = 'Gagal terhubung ke server Spreadsheet';
        const tbody = document.getElementById('trackingTableBody');
        if (tbody && enrichedOrders.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="py-12 text-center text-rose-500 font-semibold">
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
    // 1. Bangun peta PR berdasarkan No PO
    prByPoMap = {};
    if (Array.isArray(data.prList)) {
        data.prList.forEach(pr => {
            if (pr.noPo) {
                prByPoMap[normalizeKey(pr.noPo)] = pr;
            }
        });
    }

    // 2. Kumpulkan seluruh PO dari allRawOrders atau periods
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

    // 3. Jika penilai biasa login dan tidak ada satupun PO yang match dengan PIN-nya,
    // otomatis alihkan scope ke 'all' agar tidak kosong melompong
    if (scopeFilter === 'mine' && currentPin && currentPin !== '9999' && currentPin !== 'admin') {
        const hasMyPo = rawOrders.some(o => isOrderForCurrentUser(o));
        if (!hasMyPo) {
            scopeFilter = 'all';
        }
        updateScopeButtonsUi();
    }

    // 4. Perkaya setiap order dengan metadata tracking paket
    enrichedOrders = rawOrders.map((o, idx) => enrichOrderForTracking(o, idx));

    // 5. Isi dropdown periode dinamis
    const pSet = new Set();
    if (Array.isArray(data.periodList)) {
        data.periodList.forEach(p => { if (p) pSet.add(p); });
    }
    enrichedOrders.forEach(o => { if (o.periode) pSet.add(o.periode); });
    periodList = Array.from(pSet);
    populatePeriodDropdown();

    applyFiltersAndRender();

    // 6. Jika ada query param ?po=... atau hasil pencarian awal, buka otomatis detail tracking PO pertama
    if (searchQuery && filteredOrders.length > 0) {
        selectOrderForTracking(filteredOrders[0]._key, false);
    } else if (filteredOrders.length > 0 && !selectedOrderKey) {
        // Otomatis tampilkan PO pertama sebagai preview tracking paket agar user langsung melihat progresnya
        selectOrderForTracking(filteredOrders[0]._key, false);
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

    // Cek pola YYYY-MM-DD atau YYYY/MM/DD
    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) {
        const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
        return isNaN(d.getTime()) ? null : d;
    }
    // Cek pola DD/MM/YYYY atau DD-MM-YYYY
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
        if (m) {
            return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
        }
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

    let state = 'transit'; // 'delivered-ontime' | 'delivered-late' | 'overdue' | 'transit'
    let progressPct = 70;
    let currentStep = 4; // 1=PR, 2=PO Terbit, 3=Diproses Vendor, 4=Dalam Pengiriman, 5=Diterima
    let statusLabel = 'Dalam Pengiriman';
    let badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
    let barColor = '#0284c7';
    let countdownText = '-';
    let countdownClass = 'bg-slate-100 text-slate-600 border-slate-200';
    let delayDays = 0;
    let remainingDays = null;

    if (isDelivered) {
        currentStep = 5;
        progressPct = 100;
        if (expDateObj && effDateObj) {
            delayDays = Math.round((effDateObj - expDateObj) / 86400000);
        }
        if (delayDays > 0 || (order.status || '').toLowerCase().includes('terlambat')) {
            state = 'delivered-late';
            statusLabel = delayDays > 0 ? `Diterima Terlambat (+${delayDays}h)` : 'Diterima Terlambat';
            badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
            barColor = '#d97706';
            countdownText = delayDays > 0 ? `Telat ${delayDays} hari` : 'Selesai (Terlambat)';
            countdownClass = 'bg-amber-50 text-amber-700 border-amber-200';
        } else {
            state = 'delivered-ontime';
            statusLabel = 'Diterima Tepat Waktu';
            badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            barColor = '#10b981';
            countdownText = delayDays < 0 ? `${Math.abs(delayDays)}h lebih cepat` : 'Tepat Waktu';
            countdownClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
    } else {
        // Belum diterima
        if (expDateObj) {
            const diffToExp = Math.round((expDateObj - today) / 86400000);
            if (diffToExp < 0) {
                state = 'overdue';
                delayDays = Math.abs(diffToExp);
                currentStep = 4;
                progressPct = 75;
                statusLabel = `Terlambat ${delayDays} Hari`;
                badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
                barColor = '#e11d48';
                countdownText = `Lewat ${delayDays} hari`;
                countdownClass = 'bg-rose-100 text-rose-700 border-rose-200 font-bold animate-pulse';
            } else {
                state = 'transit';
                remainingDays = diffToExp;
                const hasShippedSignal = Boolean(shippedStr || trackingNo || trackingStatusRaw.toLowerCase().includes('kirim'));
                currentStep = hasShippedSignal ? 4 : 3;
                progressPct = hasShippedSignal ? 75 : 55;
                statusLabel = hasShippedSignal ? 'Dalam Pengiriman' : 'Diproses / Menunggu Tiba';
                badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
                barColor = '#0284c7';
                if (diffToExp === 0) {
                    countdownText = 'Tiba Hari Ini!';
                    countdownClass = 'bg-amber-100 text-amber-800 border-amber-300 font-bold';
                } else {
                    countdownText = `H-${diffToExp} hari lagi`;
                    countdownClass = diffToExp <= 3
                        ? 'bg-amber-50 text-amber-700 border-amber-200 font-bold'
                        : 'bg-sky-50 text-sky-700 border-sky-200';
                }
            }
        } else {
            state = 'transit';
            currentStep = (shippedStr || trackingNo) ? 4 : 3;
            progressPct = (shippedStr || trackingNo) ? 70 : 45;
            statusLabel = trackingStatusRaw || 'Dalam Proses Pengadaan';
            badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
            barColor = '#4f46e5';
            countdownText = 'Estimasi belum diisi';
            countdownClass = 'bg-slate-100 text-slate-500 border-slate-200';
        }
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
        if (noteEl) noteEl.textContent = `Menampilkan PO untuk ${currentUserName || currentPin}`;
    } else {
        btnAll.className = 'px-2.5 py-1 rounded-md text-[11px] font-bold bg-white text-blue-700 shadow-2xs transition cursor-pointer';
        btnMine.className = 'px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer';
        if (noteEl) noteEl.textContent = currentPin ? 'Menampilkan seluruh PO perusahaan' : '';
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
    // Base list: filter by scope (mine vs all) & period
    // Catatan: jika user sedang mengetik searchQuery spesifik, cari di semua scope agar cek resi PO selalu ketemu!
    let baseList = enrichedOrders.filter(o => {
        if (!searchQuery && scopeFilter === 'mine' && !isOrderForCurrentUser(o)) return false;
        if (periodFilter !== 'all' && o.periode !== periodFilter) return false;
        return true;
    });

    // Update KPI & Chip Counts berdasarkan baseList (sebelum statusFilter)
    updateSummaryAndChips(baseList);

    // Filter berdasarkan status
    let list = baseList.filter(o => {
        if (statusFilter === 'transit') return o._state === 'transit';
        if (statusFilter === 'overdue') return o._state === 'overdue';
        if (statusFilter === 'delivered') return o._isDelivered;
        if (statusFilter === 'delivered-late') return o._state === 'delivered-late';
        return true;
    });

    // Filter berdasarkan kata kunci pencarian (No PO, Barang, Vendor, Resi, Penilai)
    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        list = list.filter(o => {
            return (o.poNum || '').toLowerCase().includes(q) ||
                   (o.product || '').toLowerCase().includes(q) ||
                   (o.vendor || '').toLowerCase().includes(q) ||
                   (o.trackingNo || '').toLowerCase().includes(q) ||
                   (o.penilai || '').toLowerCase().includes(q) ||
                   (o.notes || '').toLowerCase().includes(q);
        });
    }

    // Sorting
    list.sort((a, b) => {
        if (sortOrder === 'priority') {
            const rank = s => s === 'overdue' ? 0 : (s === 'transit' ? 1 : (s === 'delivered-late' ? 2 : 3));
            const rA = rank(a._state), rB = rank(b._state);
            if (rA !== rB) return rA - rB;
            if (a._state === 'overdue') return b._delayDays - a._delayDays;
            if (a._state === 'transit') {
                return (a._remainingDays ?? 9999) - (b._remainingDays ?? 9999);
            }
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

function updateSummaryAndChips(baseList) {
    const total = baseList.length;
    const transitCount = baseList.filter(o => o._state === 'transit').length;
    const overdueCount = baseList.filter(o => o._state === 'overdue').length;
    const deliveredList = baseList.filter(o => o._isDelivered);
    const deliveredCount = deliveredList.length;
    const onTimeCount = baseList.filter(o => o._state === 'delivered-ontime').length;
    const lateDeliveredCount = baseList.filter(o => o._state === 'delivered-late').length;
    const onTimePct = deliveredCount > 0 ? Math.round((onTimeCount / deliveredCount) * 100) : 0;

    const uniqueVendors = new Set(baseList.map(o => (o.vendor || '').toLowerCase().trim()).filter(Boolean)).size;

    setText('kpiTotalPo', total);
    setText('kpiTotalVendorMeta', `${uniqueVendors} vendor terlacak`);
    setText('kpiInTransit', transitCount);
    setText('kpiOverdue', overdueCount);
    setText('kpiDelivered', deliveredCount);
    setText('kpiOnTimePct', `${onTimePct}% On-Time`);
    setText('kpiDeliveredSub', `${onTimeCount} tepat waktu · ${lateDeliveredCount} terlambat`);

    setText('chipCountAll', total);
    setText('chipCountTransit', transitCount);
    setText('chipCountOverdue', overdueCount);
    setText('chipCountDelivered', deliveredCount);
    setText('chipCountDeliveredLate', lateDeliveredCount);
}

function renderOrdersTable() {
    const tbody = document.getElementById('trackingTableBody');
    const countBadge = document.getElementById('poCountBadge');
    const pageInfo = document.getElementById('paginationInfo');
    if (!tbody) return;

    const total = filteredOrders.length;
    if (countBadge) countBadge.textContent = `${total} PO`;

    if (total === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="py-12 text-center text-slate-400">
                    <div class="text-3xl mb-2">📭</div>
                    <div class="text-sm font-bold text-slate-700">Tidak ada pesanan PO yang cocok</div>
                    <div class="text-xs text-slate-500 mt-1">Coba ubah kata kunci pencarian atau filter periode/status di atas.</div>
                    ${searchQuery || statusFilter !== 'all' || periodFilter !== 'all' ? `<button onclick="resetAllFilters()" class="mt-3 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100 transition cursor-pointer">🔄 Reset Filter</button>` : ''}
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
        const rowBg = isSelected ? 'bg-blue-50/70 ring-1 ring-inset ring-blue-200' : 'hover:bg-slate-50/80';

        return `
        <tr onclick="selectOrderForTracking('${escAttr(o._key)}', true)" class="${rowBg} cursor-pointer transition">
            <td class="py-3 px-3 align-top whitespace-nowrap">
                <div class="font-mono font-bold text-blue-700 text-xs">${esc(o.poNum || '-')}</div>
                <div class="flex items-center gap-1.5 mt-1">
                    <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">${esc(o.periode || '-')}</span>
                    ${o._orderDateStr !== '-' ? `<span class="text-[10px] text-slate-400">${esc(formatDateId(o._orderDateStr))}</span>` : ''}
                </div>
            </td>
            <td class="py-3 px-3 align-top max-w-[300px]">
                <div class="font-bold text-slate-900 text-xs leading-snug line-clamp-2" title="${esc(o.product)}">${esc(o.product || '-')}</div>
                <div class="text-[11px] text-slate-500 mt-0.5 truncate" title="${esc(o.vendor)}">🏢 ${esc(o.vendor || '-')}</div>
                ${o.trackingNo ? `<div class="text-[10px] font-mono text-indigo-600 mt-0.5">Resi: ${esc(o.trackingNo)}</div>` : ''}
            </td>
            <td class="py-3 px-3 align-top whitespace-nowrap min-w-[190px]">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${o._badgeClass}">
                        ${esc(o._statusLabel)}
                    </span>
                    <span class="text-[10px] font-mono font-bold text-slate-500">${o._progressPct}%</span>
                </div>
                <div class="flex items-center gap-1 w-full max-w-[180px]">
                    ${renderMiniSegments(o._currentStep, o._barColor, o._state === 'overdue')}
                </div>
            </td>
            <td class="py-3 px-3 align-top whitespace-nowrap">
                <div class="font-semibold text-slate-800 text-xs">${esc(formatDateId(o.expectedDate))}</div>
                <span class="inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[10px] border ${o._countdownClass}">
                    ${esc(o._countdownText)}
                </span>
            </td>
            <td class="py-3 px-3 align-top whitespace-nowrap">
                ${o._isDelivered
                    ? `<div class="font-bold text-emerald-700 text-xs">${esc(formatDateId(o.effectiveDate))}</div><div class="text-[10px] text-slate-400">Tercatat diterima</div>`
                    : `<div class="text-slate-400 italic text-[11px]">Belum Diterima</div>`
                }
            </td>
            <td class="py-3 px-3 align-top text-center whitespace-nowrap">
                <button onclick="event.stopPropagation(); selectOrderForTracking('${escAttr(o._key)}', true)" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${isSelected ? 'bg-blue-600 text-white shadow-xs' : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'} transition cursor-pointer">
                    <span>📍</span>
                    <span>${isSelected ? 'Dilacak' : 'Lacak'}</span>
                </button>
            </td>
        </tr>`;
    }).join('');

    if (pageInfo) {
        pageInfo.textContent = `Menampilkan ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, total)} dari ${total} pesanan`;
    }
    renderPagination(totalPages);
}

function renderMiniSegments(currentStep, color, isOverdue) {
    let html = '';
    for (let s = 1; s <= 5; s++) {
        const done = s <= currentStep;
        const bg = done ? color : '#e2e8f0';
        const pulse = (isOverdue && s === currentStep) ? 'animate-pulse' : '';
        html += `<div class="h-1.5 flex-1 rounded-full ${pulse}" style="background:${bg};"></div>`;
    }
    return html;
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
// TRACKING VISUALIZER DETAIL (ALA TRACKING PAKET)
// =====================================================
function focusBestMatchOrder() {
    if (filteredOrders.length === 0) {
        showToast('Tidak ditemukan PO yang sesuai pencarian.');
        return;
    }
    selectOrderForTracking(filteredOrders[0]._key, true);
}

function selectOrderForTracking(orderKey, shouldScroll) {
    const order = enrichedOrders.find(o => o._key === orderKey);
    if (!order) return;

    selectedOrderKey = orderKey;
    const section = document.getElementById('trackingDetailSection');
    if (section) section.style.display = 'block';

    // Header details
    const badgeEl = document.getElementById('detailStatusBadge');
    if (badgeEl) {
        badgeEl.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${order._badgeClass}`;
        const icon = order._isDelivered ? '✅' : (order._state === 'overdue' ? '🚨' : '🚚');
        badgeEl.textContent = `${icon} ${order._statusLabel}`;
    }

    setText('detailPeriodBadge', `📅 ${order.periode || '-'}`);
    setText('detailPoNum', order.poNum || '-');
    setText('detailProduct', order.product || 'Pengadaan Barang/Jasa');
    setText('detailVendor', order.vendor || '-');
    setText('detailProgressPct', `${order._progressPct}% Selesai`);

    // PR & Penilai info
    const prWrap = document.getElementById('detailPrWrap');
    if (prWrap) {
        if (order._linkedPr) {
            prWrap.style.display = 'inline-flex';
            setText('detailPrInfo', `${order._linkedPr.noPr} (${order._linkedPr.pemohon || order._linkedPr.departemen || '-'})`);
        } else {
            prWrap.style.display = 'none';
        }
    }

    const penilaiWrap = document.getElementById('detailPenilaiWrap');
    if (penilaiWrap) {
        if (order.penilai) {
            penilaiWrap.style.display = 'inline-flex';
            setText('detailPenilai', order.penilai);
        } else {
            penilaiWrap.style.display = 'none';
        }
    }

    // Countdown / SLA Box
    const cdBox = document.getElementById('detailCountdownBox');
    if (cdBox) {
        if (order._state === 'delivered-ontime') {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-emerald-50 border-emerald-200 text-xs font-bold text-emerald-800';
            cdBox.textContent = `🎉 Diterima tepat waktu pada ${formatDateId(order.effectiveDate)}`;
        } else if (order._state === 'delivered-late') {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-amber-50 border-amber-200 text-xs font-bold text-amber-800';
            cdBox.textContent = `🟠 Diterima ${formatDateId(order.effectiveDate)} (${order._delayDays > 0 ? 'terlambat ' + order._delayDays + ' hari' : 'lewat estimasi'})`;
        } else if (order._state === 'overdue') {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-rose-50 border-rose-200 text-xs font-bold text-rose-700';
            cdBox.textContent = `🚨 Terlambat ${order._delayDays} hari dari estimasi (${formatDateId(order.expectedDate)})`;
        } else if (order._remainingDays === 0) {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-amber-50 border-amber-300 text-xs font-bold text-amber-800';
            cdBox.textContent = `📍 Dijadwalkan tiba hari ini (${formatDateId(order.expectedDate)})`;
        } else if (order._remainingDays !== null) {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-sky-50 border-sky-200 text-xs font-bold text-sky-800';
            cdBox.textContent = `⏳ Estimasi tiba dalam ${order._remainingDays} hari lagi (${formatDateId(order.expectedDate)})`;
        } else {
            cdBox.className = 'px-3.5 py-2 rounded-xl border bg-slate-50 border-slate-200 text-xs font-bold text-slate-700';
            cdBox.textContent = `📦 Sedang dalam proses pengadaan vendor`;
        }
    }

    // Ringkasan 4 kotak
    setText('detailOrderDate', formatDateId(order._orderDateStr));
    setText('detailExpectedDate', formatDateId(order.expectedDate));
    setText('detailEffectiveDate', order._isDelivered ? formatDateId(order.effectiveDate) : 'Belum Diterima');

    if (order.trackingNo) {
        setText('detailExtraLabel', 'No. Resi / Kurir');
        setText('detailExtraVal', order.trackingNo);
    } else if (order.qty) {
        setText('detailExtraLabel', 'Jumlah / Qty');
        setText('detailExtraVal', order.qty);
    } else if (order._shippedStr) {
        setText('detailExtraLabel', 'Tanggal Kirim');
        setText('detailExtraVal', formatDateId(order._shippedStr));
    } else {
        setText('detailExtraLabel', 'Kategori / Periode');
        setText('detailExtraVal', order.periode || '-');
    }

    const notesBox = document.getElementById('detailNotesBox');
    if (notesBox) {
        if (order.notes) {
            notesBox.style.display = 'block';
            setText('detailNotes', order.notes);
        } else {
            notesBox.style.display = 'none';
        }
    }

    // Render 5-Step Stepper & Timeline Log
    renderTrackingStepper(order);
    renderTrackingTimeline(order);
    renderOrdersTable();

    if (shouldScroll && section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
            icon: '📝',
            title: 'Permintaan (PR)',
            sub: order._linkedPr ? order._linkedPr.noPr : 'Permintaan User',
            date: order._linkedPr && order._linkedPr.tanggal !== '-' ? formatDateId(order._linkedPr.tanggal) : 'Terverifikasi'
        },
        {
            step: 2,
            icon: '📄',
            title: 'PO Diterbitkan',
            sub: order.poNum || '-',
            date: order._orderDateStr !== '-' ? formatDateId(order._orderDateStr) : order.periode
        },
        {
            step: 3,
            icon: '🏭',
            title: 'Diproses Vendor',
            sub: order.vendor ? order.vendor.split(' ').slice(0, 3).join(' ') : 'Vendor',
            date: order._currentStep >= 3 ? (order._shippedStr ? 'Selesai diproses' : 'Aktif') : 'Menunggu'
        },
        {
            step: 4,
            icon: '🚚',
            title: order._state === 'overdue' ? 'Pengiriman Terlambat' : 'Dalam Pengiriman',
            sub: order.trackingNo ? `Resi: ${order.trackingNo}` : `Est: ${formatDateId(order.expectedDate)}`,
            date: order._shippedStr ? `Kirim ${formatDateId(order._shippedStr)}` : (order._isDelivered ? 'Tiba' : order._countdownText)
        },
        {
            step: 5,
            icon: '📦',
            title: 'Barang Diterima',
            sub: order._isDelivered ? order._statusLabel : 'Menunggu Penerimaan',
            date: order._isDelivered ? formatDateId(order.effectiveDate) : '-'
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
            circleClass = 'bg-emerald-500 border-2 border-emerald-500 text-white shadow-xs';
            titleClass = 'text-slate-900';
            lineColor = '#10b981';
        } else if (isCurrent) {
            if (order._state === 'overdue') {
                circleClass = 'bg-rose-500 border-4 border-rose-100 text-white shadow-sm animate-pulse';
                titleClass = 'text-rose-700';
            } else {
                circleClass = 'bg-blue-600 border-4 border-blue-100 text-white shadow-sm';
                titleClass = 'text-blue-700';
            }
        }

        return `
        <div class="flex-1 flex flex-col items-center text-center relative px-1">
            ${!isLast ? `<div class="absolute top-4 left-1/2 w-full h-1 -z-0 rounded-full" style="background:${lineColor};"></div>` : ''}
            <div class="relative z-10 w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold ${circleClass} transition-all">
                ${isDone ? '✓' : st.icon}
            </div>
            <div class="mt-2 text-[11px] font-bold leading-tight ${titleClass}">${esc(st.title)}</div>
            <div class="text-[10px] text-slate-500 mt-0.5 truncate max-w-[125px]" title="${esc(st.sub)}">${esc(st.sub)}</div>
            <div class="text-[10px] font-semibold mt-0.5 ${isCurrent && order._state === 'overdue' ? 'text-rose-600' : 'text-slate-400'}">${esc(st.date)}</div>
        </div>`;
    }).join('');
}

function renderTrackingTimeline(order) {
    const container = document.getElementById('detailTimelineList');
    if (!container) return;

    // Susun event timeline kronologis (terlama -> terbaru), lalu dibalik agar terbaru di atas
    const events = [];

    // 1. PR (jika tersedia)
    if (order._linkedPr) {
        events.push({
            date: order._linkedPr.tanggal !== '-' ? formatDateId(order._linkedPr.tanggal) : order.periode,
            title: `Purchase Request (${order._linkedPr.noPr}) Disetujui`,
            desc: `Permintaan diajukan oleh ${order._linkedPr.pemohon || 'User'} (${order._linkedPr.departemen || '-'}).`,
            state: 'done'
        });
    }

    // 2. PO Diterbitkan
    events.push({
        date: order._orderDateStr !== '-' ? formatDateId(order._orderDateStr) : order.periode,
        title: `PO ${order.poNum} Diterbitkan ke Vendor`,
        desc: `Pesanan "${order.product}" diterbitkan kepada ${order.vendor}.`,
        state: 'done'
    });

    // 3. Diproses / Dikirim
    if (order._shippedStr || order.trackingNo || order._currentStep >= 3) {
        events.push({
            date: order._shippedStr ? formatDateId(order._shippedStr) : (order._orderDateStr !== '-' ? formatDateId(order._orderDateStr) : order.periode),
            title: (order._shippedStr || order.trackingNo) ? 'Barang Dikirim oleh Vendor' : 'Pesanan Diproses oleh Vendor',
            desc: [
                order.trackingNo ? `No. Resi / Ekspedisi: ${order.trackingNo}` : 'Vendor menyiapkan pengadaan/pengiriman barang & jasa.',
                order.notes ? `Catatan: ${order.notes}` : ''
            ].filter(Boolean).join(' · '),
            state: (order._currentStep === 3 && !order._isDelivered) ? 'active' : 'done'
        });
    }

    // 4. Estimasi Tiba / Status Saat Ini (jika belum diterima)
    if (!order._isDelivered) {
        if (order._state === 'overdue') {
            events.push({
                date: `Estimasi: ${formatDateId(order.expectedDate)}`,
                title: `Terlambat ${order._delayDays} Hari (Barang Belum Diterima)`,
                desc: `Batas waktu kedatangan (${formatDateId(order.expectedDate)}) telah terlewat. Perlu follow-up ke ${order.vendor}.`,
                state: 'overdue'
            });
        } else {
            events.push({
                date: order.expectedDate !== '-' ? `Estimasi Tiba: ${formatDateId(order.expectedDate)}` : 'Dalam Proses',
                title: 'Dalam Pengiriman / Menunggu Kedatangan',
                desc: order._remainingDays !== null
                    ? (order._remainingDays === 0 ? 'Dijadwalkan tiba hari ini di lokasi penerimaan.' : `Estimasi tiba ${order._remainingDays} hari lagi dari hari ini.`)
                    : 'Menunggu konfirmasi tanggal tiba dari vendor.',
                state: 'active'
            });
        }
    } else {
        // 5. Sudah Diterima
        events.push({
            date: formatDateId(order.effectiveDate),
            title: order._state === 'delivered-late'
                ? `Barang Diterima (Terlambat ${order._delayDays > 0 ? order._delayDays + ' hari' : ''})`
                : 'Barang Telah Diterima (Selesai · Tepat Waktu)',
            desc: order.expectedDate !== '-'
                ? `Diterima tanggal ${formatDateId(order.effectiveDate)} (Estimasi awal: ${formatDateId(order.expectedDate)}).`
                : `Barang telah diterima oleh tim penerima pada ${formatDateId(order.effectiveDate)}.`,
            state: order._state === 'delivered-late' ? 'warn' : 'done-final'
        });
    }

    // Balik agar terbaru berada di paling atas
    const reversed = events.slice().reverse();

    container.innerHTML = reversed.map((ev, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === reversed.length - 1;

        let dotClass = 'bg-slate-300 border-slate-100';
        let titleColor = 'text-slate-700';

        if (ev.state === 'done-final') {
            dotClass = 'bg-emerald-500 ring-4 ring-emerald-100';
            titleColor = 'text-emerald-800';
        } else if (ev.state === 'warn') {
            dotClass = 'bg-amber-500 ring-4 ring-amber-100';
            titleColor = 'text-amber-800';
        } else if (ev.state === 'overdue') {
            dotClass = 'bg-rose-500 ring-4 ring-rose-100 animate-pulse';
            titleColor = 'text-rose-700';
        } else if (ev.state === 'active') {
            dotClass = 'bg-blue-600 ring-4 ring-blue-100';
            titleColor = 'text-blue-700';
        } else if (ev.state === 'done') {
            dotClass = isFirst ? 'bg-blue-600 ring-4 ring-blue-100' : 'bg-emerald-500';
            titleColor = 'text-slate-800';
        }

        return `
        <div class="relative pl-6 ${isLast ? '' : 'pb-4'}">
            ${!isLast ? '<div class="absolute left-[7px] top-3 bottom-0 w-0.5 bg-slate-200"></div>' : ''}
            <div class="absolute left-0 top-1.5 w-3.5 h-3.5 rounded-full ${dotClass}"></div>
            <div class="text-[10.5px] font-mono font-semibold text-slate-400">${esc(ev.date)}</div>
            <div class="text-xs font-bold ${titleColor} mt-0.5">${esc(ev.title)}</div>
            <div class="text-[11px] text-slate-600 mt-0.5 leading-relaxed">${esc(ev.desc)}</div>
        </div>`;
    }).join('');
}

// =====================================================
// CLIPBOARD & HELPER ACTIONS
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
    }, 2800);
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
