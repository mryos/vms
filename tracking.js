// =====================================================
// KONFIGURASI API SPREADSHEET
// =====================================================
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwtjtASgz_Pr-dY0woFBXYzHSGxk0-PHGmD4QpNgPT6zdsg8rJy-YLKx5EVflQvJ2gx4Q/exec';

// =====================================================
// STATE
// =====================================================
let enrichedOrders = [];
let prByPoMap = {};
let selectedOrder = null;

let isDataLoaded = false;
let isLoadingData = false;
let pendingSearchAfterLoad = false;

let currentPin = '';
let currentUserName = '';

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
        }
    } else if (navPenilaianText) {
        navPenilaianText.textContent = 'Login Penilai';
    }
}

function checkUrlQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const poParam = params.get('po') || params.get('q');
    if (poParam) {
        const input = document.getElementById('trackingSearchInput');
        const clearBtn = document.getElementById('clearSearchBtn');
        if (input) input.value = poParam.trim();
        if (clearBtn) clearBtn.style.display = 'block';
        pendingSearchAfterLoad = true;
    }
}

function initSearchInput() {
    const input = document.getElementById('trackingSearchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    if (!input) return;

    input.addEventListener('input', () => {
        const val = input.value.trim();
        if (clearBtn) clearBtn.style.display = val ? 'block' : 'none';
        if (!val) {
            hideAllResultSections();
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
    hideAllResultSections();
}

function hideAllResultSections() {
    selectedOrder = null;
    setDisplay('trackingFeedbackSection', 'none');
    setDisplay('trackingMultiMatchSection', 'none');
    setDisplay('trackingDetailSection', 'none');
}

// =====================================================
// FETCH DATA FROM SPREADSHEET
// =====================================================
async function loadTrackingData(isManualRefresh) {
    isLoadingData = true;
    setSyncIndicator('amber', 'Menghubungkan ke data PO...');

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

        isDataLoaded = true;
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setSyncIndicator('emerald', `Siap melacak · Sinkron ${hh}:${mm}`);

        if (isManualRefresh) {
            showToast('Data PO terbaru berhasil dimuat.');
        }

        if (pendingSearchAfterLoad) {
            pendingSearchAfterLoad = false;
            searchOrderByPo();
        }
    } catch (err) {
        console.error('Gagal memuat data tracking PO:', err);
        setSyncIndicator('rose', 'Gagal terhubung ke server');
        if (pendingSearchAfterLoad) {
            pendingSearchAfterLoad = false;
            showFeedback('⚠️', 'Gagal Memuat Data', 'Tidak dapat terhubung ke server Spreadsheet. Klik "Muat Ulang Data" lalu coba lagi.');
        }
    } finally {
        isLoadingData = false;
    }
}

function setSyncIndicator(color, text) {
    const dot = document.getElementById('syncDot');
    const txt = document.getElementById('syncText');
    if (dot) {
        const cls = color === 'emerald'
            ? 'bg-emerald-500'
            : (color === 'rose' ? 'bg-rose-500' : 'bg-amber-400 animate-pulse');
        dot.className = `w-1.5 h-1.5 rounded-full ${cls}`;
    }
    if (txt) txt.textContent = text;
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

    enrichedOrders = collected.map((o, idx) => enrichOrderForTracking(o, idx));
}

// =====================================================
// PENCARIAN KHUSUS BERDASARKAN NOMOR PO
// =====================================================
function searchOrderByPo() {
    const input = document.getElementById('trackingSearchInput');
    const queryRaw = input ? input.value.trim() : '';

    if (!queryRaw) {
        hideAllResultSections();
        showFeedback('📦', 'Masukkan Nomor PO', 'Ketik Nomor PO terlebih dahulu lalu tekan Lacak PO.');
        if (input) input.focus();
        return;
    }

    if (!isDataLoaded) {
        pendingSearchAfterLoad = true;
        hideAllResultSections();
        showFeedback('⏳', 'Sedang Mencari Pesanan...', `Mengambil data terbaru untuk No. PO "${queryRaw}"...`);
        return;
    }

    const qNorm = normalizeKey(queryRaw);

    if (qNorm.length < 4) {
        hideAllResultSections();
        showFeedback('🔎', 'Nomor PO Terlalu Singkat', 'Masukkan Nomor PO yang lebih lengkap (minimal 4 karakter) untuk melacak pesanan.');
        return;
    }

    // 1. Cari exact match pada No. PO
    const exactMatches = enrichedOrders.filter(o => normalizeKey(o.poNum) === qNorm);
    if (exactMatches.length === 1) {
        displaySingleOrderDetail(exactMatches[0]);
        return;
    }
    if (exactMatches.length > 1) {
        // Satu No. PO bisa memiliki beberapa baris item barang/jasa
        displayMultiMatchOptions(exactMatches, `Ditemukan ${exactMatches.length} item pada No. PO "${exactMatches[0].poNum}":`);
        displaySingleOrderDetail(exactMatches[0], true);
        return;
    }

    // 2. Cari partial match khusus di kolom No. PO
    const partialMatches = enrichedOrders.filter(o => normalizeKey(o.poNum).includes(qNorm));

    if (partialMatches.length === 0) {
        hideAllResultSections();
        showFeedback('📭', 'Nomor PO Tidak Ditemukan', `Tidak ada pesanan dengan Nomor PO "${queryRaw}". Periksa kembali penulisan No. PO Anda.`);
        return;
    }

    if (partialMatches.length === 1) {
        displaySingleOrderDetail(partialMatches[0]);
        return;
    }

    // Cek jumlah No. PO unik agar tidak menampilkan list massal jika input terlalu umum (misal "2026" atau "PO/EKI")
    const uniquePoCount = new Set(partialMatches.map(o => normalizeKey(o.poNum))).size;
    if (uniquePoCount > 8) {
        hideAllResultSections();
        showFeedback('🔎', 'Nomor PO Belum Spesifik', `Kata kunci "${queryRaw}" cocok dengan terlalu banyak pesanan. Mohon masukkan Nomor PO yang lebih lengkap.`);
        return;
    }

    hideAllResultSections();
    displayMultiMatchOptions(partialMatches, `Ditemukan ${partialMatches.length} pesanan yang cocok, silakan pilih:`);
}

function showFeedback(icon, title, desc) {
    setText('feedbackIcon', icon);
    setText('feedbackTitle', title);
    setText('feedbackDesc', desc);
    setDisplay('trackingFeedbackSection', 'block');
}

function displayMultiMatchOptions(orders, titleText) {
    setText('multiMatchTitle', titleText);
    const listEl = document.getElementById('multiMatchList');
    if (!listEl) return;

    listEl.innerHTML = orders.map(o => `
        <button type="button" onclick="selectFromMatches('${escAttr(o._key)}')" class="w-full text-left py-2.5 px-2 hover:bg-blue-50/70 rounded-lg flex items-center justify-between gap-3 transition cursor-pointer">
            <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono font-bold text-blue-700 text-xs">${esc(o.poNum)}</span>
                    <span class="text-[10.5px] font-semibold text-slate-400">${esc(o.periode || '-')}</span>
                </div>
                <div class="text-xs font-semibold text-slate-800 truncate mt-0.5">${esc(o.product || '-')}</div>
                <div class="text-[11px] text-slate-500 truncate">${esc(o.vendor || '-')}</div>
            </div>
            <span class="shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${o._badgeClass}">
                ${esc(o._statusLabel)}
            </span>
        </button>
    `).join('');

    setDisplay('trackingMultiMatchSection', 'block');
}

function selectFromMatches(orderKey) {
    const order = enrichedOrders.find(o => o._key === orderKey);
    if (!order) return;
    displaySingleOrderDetail(order, true);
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
    let currentStep = 3; // 1=PO Dibuat, 2=Diproses Vendor, 3=Dalam Pengiriman, 4=Barang Diterima
    let statusLabel = 'Dalam Pengiriman';
    let badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
    let delayDays = 0;
    let remainingDays = null;

    if (isDelivered) {
        currentStep = 4;
        if (expDateObj && effDateObj) {
            delayDays = Math.round((effDateObj - expDateObj) / 86400000);
        }
        if (delayDays > 0 || (order.status || '').toLowerCase().includes('terlambat')) {
            state = 'delivered-late';
            statusLabel = delayDays > 0 ? `Diterima Terlambat (+${delayDays}h)` : 'Diterima Terlambat';
            badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
        } else {
            state = 'delivered-ontime';
            statusLabel = 'Diterima Tepat Waktu';
            badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
    } else if (expDateObj) {
        const diffToExp = Math.round((expDateObj - today) / 86400000);
        if (diffToExp < 0) {
            state = 'overdue';
            delayDays = Math.abs(diffToExp);
            currentStep = 3;
            statusLabel = `Terlambat ${delayDays} Hari`;
            badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
        } else {
            state = 'transit';
            remainingDays = diffToExp;
            const hasShippedSignal = Boolean(shippedStr || trackingNo || trackingStatusRaw.toLowerCase().includes('kirim'));
            currentStep = hasShippedSignal ? 3 : 2;
            statusLabel = hasShippedSignal ? 'Dalam Pengiriman' : 'Diproses Vendor';
            badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
        }
    } else {
        state = 'transit';
        currentStep = (shippedStr || trackingNo) ? 3 : 2;
        statusLabel = trackingStatusRaw || 'Dalam Proses';
        badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
    }

    const linkedPr = prByPoMap[normalizeKey(order.poNum)] || null;

    return {
        ...order,
        _key: `${order.poNum || 'PO'}__${order.periode || ''}__${index}`,
        _orderDateStr: orderDateStr,
        _shippedStr: shippedStr,
        _isDelivered: isDelivered,
        _state: state,
        _currentStep: currentStep,
        _statusLabel: statusLabel,
        _badgeClass: badgeClass,
        _delayDays: delayDays,
        _remainingDays: remainingDays,
        _linkedPr: linkedPr
    };
}

// =====================================================
// TAMPILAN DETAIL TRACKING PAKET (4 LANGKAH)
// =====================================================
function displaySingleOrderDetail(order, keepMultiMatchOpen) {
    selectedOrder = order;
    setDisplay('trackingFeedbackSection', 'none');
    if (!keepMultiMatchOpen) {
        setDisplay('trackingMultiMatchSection', 'none');
    }
    setDisplay('trackingDetailSection', 'block');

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
    if (!selectedOrder) return;
    copyTextToClipboard(selectedOrder.poNum, `Nomor PO "${selectedOrder.poNum}" disalin.`);
}

function copyFollowUpMessage() {
    if (!selectedOrder) return;

    const statusInfo = selectedOrder._isDelivered
        ? `telah diterima pada ${formatDateId(selectedOrder.effectiveDate)}`
        : (selectedOrder._state === 'overdue'
            ? `sudah melewati estimasi kedatangan (${formatDateId(selectedOrder.expectedDate)}, terlambat ${selectedOrder._delayDays} hari) dan belum diterima`
            : `memiliki estimasi kedatangan pada ${formatDateId(selectedOrder.expectedDate)}`);

    const msg = `Halo Tim ${selectedOrder.vendor},\n\nKami dari PT Etos Kreatif Indonesia ingin menanyakan update pengiriman untuk:\n- No. PO: ${selectedOrder.poNum}\n- Item/Jasa: ${selectedOrder.product}\n- Status saat ini: ${statusInfo}\n\nMohon informasinya mengenai posisi barang / nomor resi pengiriman terbaru. Terima kasih.`;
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

function setDisplay(id, val) {
    const el = document.getElementById(id);
    if (el) el.style.display = val;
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
