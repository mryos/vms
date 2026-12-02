// =====================================================
// KONFIGURASI SPREADSHEET TRACKER (ETOS, FHI, FH)
// =====================================================
const TRACKER_SPREADSHEET_ID = '1gD-hsH3zzzF8Hn7cvkCsvBp6CQc-MFPOrAjtgBp7-hg';
const TRACKER_SHEETS = [
    { entity: 'ETOS', gid: '0' },
    { entity: 'FHI', gid: '60480486' },
    { entity: 'FH', gid: '1813251423' }
];

// =====================================================
// STATE
// =====================================================
let lastMatchedOrders = [];
let selectedOrder = null;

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
    const poParam = params.get('po') || params.get('pr') || params.get('q');
    if (poParam) {
        const input = document.getElementById('trackingSearchInput');
        const clearBtn = document.getElementById('clearSearchBtn');
        if (input) input.value = poParam.trim();
        if (clearBtn) clearBtn.style.display = 'block';
        searchOrder();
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
    lastMatchedOrders = [];
    setDisplay('trackingFeedbackSection', 'none');
    setDisplay('trackingMultiMatchSection', 'none');
    setDisplay('trackingDetailSection', 'none');
}

// =====================================================
// QUERY LANGSUNG KE GOOGLE SHEETS (GVIZ) PER NOMOR PO/PR
// =====================================================
async function searchOrder() {
    const input = document.getElementById('trackingSearchInput');
    const queryRaw = input ? input.value.trim() : '';

    if (!queryRaw) {
        hideAllResultSections();
        showFeedback('📦', 'Masukkan Nomor PO / PR', 'Ketik Nomor PO atau Nomor PR terlebih dahulu lalu tekan Lacak.');
        if (input) input.focus();
        return;
    }

    const qClean = queryRaw.replace(/['"\\]/g, '').trim();
    if (qClean.length < 5) {
        hideAllResultSections();
        showFeedback('🔎', 'Nomor Terlalu Singkat', 'Masukkan Nomor PO atau Nomor PR yang lebih lengkap (minimal 5 karakter).');
        return;
    }

    setSearchLoading(true);
    hideAllResultSections();

    try {
        const qLower = qClean.toLowerCase();
        const tq = `select * where lower(T) contains '${qLower}' or lower(H) contains '${qLower}'`;

        const results = await Promise.all(
            TRACKER_SHEETS.map(sheet => fetchSheetMatches(sheet, tq))
        );

        const allMatches = results.flat().filter(o => o.poNum || o.prNum);

        if (allMatches.length === 0) {
            showFeedback('📭', 'Pesanan Tidak Ditemukan', `Tidak ditemukan data untuk "${queryRaw}" di sheet ETOS, FHI, maupun FH.`);
            return;
        }

        // Prioritaskan exact match pada Nomor PO atau Nomor PR jika ada
        const qNorm = normalizeKey(qClean);
        const exactMatches = allMatches.filter(o =>
            normalizeKey(o.poNum) === qNorm || normalizeKey(o.prNum) === qNorm
        );

        const matchesToUse = exactMatches.length > 0 ? exactMatches : allMatches;

        // Cek jumlah pasangan (PO + PR) unik agar query umum (misal "2026/") tidak menampilkan list massal
        const uniqueOrderKeys = new Set(matchesToUse.map(o => `${o.entity}__${normalizeKey(o.poNum)}__${normalizeKey(o.prNum)}`));
        if (exactMatches.length === 0 && uniqueOrderKeys.size > 12) {
            showFeedback('🔎', 'Nomor Belum Spesifik', `Kata kunci "${queryRaw}" cocok dengan terlalu banyak pesanan. Mohon masukkan Nomor PO atau PR yang lebih lengkap.`);
            return;
        }

        lastMatchedOrders = matchesToUse.map((o, idx) => enrichOrderForTracking(o, idx));

        if (lastMatchedOrders.length === 1) {
            displaySingleOrderDetail(lastMatchedOrders[0], false);
        } else if (uniqueOrderKeys.size === 1) {
            // Satu PO/PR yang punya beberapa baris item barang
            displaySingleOrderDetail(lastMatchedOrders[0], true);
            displayMultiMatchOptions(
                lastMatchedOrders,
                `Pesanan ini memiliki ${lastMatchedOrders.length} item barang/jasa:`
            );
        } else {
            // Beberapa PO/PR berbeda yang cocok (<= 12)
            displayMultiMatchOptions(
                lastMatchedOrders,
                `Ditemukan ${lastMatchedOrders.length} hasil yang cocok, silakan pilih:`
            );
        }
    } catch (err) {
        console.error('Gagal melacak pesanan:', err);
        showFeedback('⚠️', 'Gagal Mengakses Data Spreadsheet', 'Periksa koneksi internet Anda lalu coba klik Lacak kembali.');
    } finally {
        setSearchLoading(false);
    }
}

async function fetchSheetMatches(sheetMeta, tq) {
    const url = `https://docs.google.com/spreadsheets/d/${TRACKER_SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=${encodeURIComponent(sheetMeta.gid)}&headers=3&tq=${encodeURIComponent(tq)}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} on ${sheetMeta.entity}`);
    const text = await resp.text();

    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1) return [];

    const json = JSON.parse(text.slice(start, end + 1));
    if (!json.table || !Array.isArray(json.table.rows)) return [];

    return mapGvizTableToOrders(json.table, sheetMeta.entity);
}

function mapGvizTableToOrders(table, entityName) {
    const cols = table.cols || [];
    const colIdx = {
        pemohon: findColIndex(cols, ['pemohon'], 'D'),
        kantor: findColIndex(cols, ['kantor'], 'E'),
        departemen: findColIndex(cols, ['departemen'], 'F'),
        divisi: findColIndex(cols, ['divisi'], 'G'),
        prNum: findColIndex(cols, ['nomor pr'], 'H'),
        prDate: findColIndex(cols, ['tanggal create pr', 'tanggal dokumen'], 'I'),
        deskripsi: findColIndex(cols, ['deskripsi pesanan'], 'J'),
        qty: findColIndex(cols, ['qty'], 'L', ['realisasi']),
        statusPesanan: findColIndex(cols, ['status pesanan'], 'N'),
        prConfirmedDate: findColIndex(cols, ['tanggal pr confirmed'], 'O'),
        rfqDate: findColIndex(cols, ['tanggal rfq'], 'R'),
        quotationDate: findColIndex(cols, ['tanggal quotation'], 'S'),
        poNum: findColIndex(cols, ['nomor po'], 'T'),
        poDate: findColIndex(cols, ['tanggal po'], 'U', ['confirmed', 'due date']),
        dueDatePo: findColIndex(cols, ['due date po'], 'V'),
        poConfirmedDate: findColIndex(cols, ['tanggal po confirmed'], 'W'),
        poSentDate: findColIndex(cols, ['po sent to vendor'], 'X'),
        receivedDate: findColIndex(cols, ['tanggal barang diterima', 'jasa selesai'], 'AB'),
        targetDoVendor: findColIndex(cols, ['target do vendor'], 'AC'),
        predikatDo: findColIndex(cols, ['predikat do vendor'], 'AE'),
        realisasiBarang: findColIndex(cols, ['realisasi nama barang'], 'AI'),
        qtyRealisasi: findColIndex(cols, ['qty realisasi'], 'AK'),
        vendor: findColIndex(cols, ['vendor'], 'AS', ['target do', 'predikat do', 'sent to', 'approval']),
        penerima: findColIndex(cols, ['penerima'], 'AT'),
        keterangan: findColIndex(cols, ['keterangan'], 'AY'),
        handOverDate: findColIndex(cols, ['tanggal hand over', 'hand over'], 'AZ')
    };

    const getCellText = (row, idx) => {
        if (idx < 0 || !row.c || !row.c[idx]) return '';
        const cell = row.c[idx];
        if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
            return String(cell.f).trim();
        }
        if (cell.v === undefined || cell.v === null) return '';
        const raw = String(cell.v).trim();
        // Tangani format Date(YYYY,M,D) dari Google Visualization API bila tidak memiliki .f
        const gvizDate = raw.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)/);
        if (gvizDate) {
            const d = new Date(parseInt(gvizDate[1], 10), parseInt(gvizDate[2], 10), parseInt(gvizDate[3], 10));
            return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        }
        return raw;
    };

    return table.rows.map(row => {
        const realisasiProd = getCellText(row, colIdx.realisasiBarang);
        const deskripsiProd = getCellText(row, colIdx.deskripsi);
        return {
            entity: entityName,
            pemohon: getCellText(row, colIdx.pemohon),
            kantor: getCellText(row, colIdx.kantor),
            departemen: getCellText(row, colIdx.departemen),
            divisi: getCellText(row, colIdx.divisi),
            prNum: getCellText(row, colIdx.prNum),
            prDate: getCellText(row, colIdx.prDate),
            product: realisasiProd || deskripsiProd || 'Barang / Jasa',
            qty: getCellText(row, colIdx.qtyRealisasi) || getCellText(row, colIdx.qty),
            statusPesanan: getCellText(row, colIdx.statusPesanan),
            prConfirmedDate: getCellText(row, colIdx.prConfirmedDate),
            rfqDate: getCellText(row, colIdx.rfqDate),
            quotationDate: getCellText(row, colIdx.quotationDate),
            poNum: getCellText(row, colIdx.poNum),
            poDate: getCellText(row, colIdx.poDate),
            dueDatePo: getCellText(row, colIdx.dueDatePo),
            poConfirmedDate: getCellText(row, colIdx.poConfirmedDate),
            poSentDate: getCellText(row, colIdx.poSentDate),
            receivedDate: getCellText(row, colIdx.receivedDate),
            targetDoVendor: getCellText(row, colIdx.targetDoVendor),
            predikatDo: getCellText(row, colIdx.predikatDo),
            vendor: getCellText(row, colIdx.vendor),
            penerima: getCellText(row, colIdx.penerima),
            keterangan: getCellText(row, colIdx.keterangan),
            handOverDate: getCellText(row, colIdx.handOverDate)
        };
    });
}

function findColIndex(cols, keywords, fallbackId, excludeKeywords = []) {
    // 1. Cari berdasarkan label kolom (case-insensitive)
    for (let i = 0; i < cols.length; i++) {
        const lbl = (cols[i].label || '').toLowerCase().trim();
        if (!lbl) continue;
        if (excludeKeywords.some(ex => lbl.includes(ex))) continue;
        if (keywords.some(kw => lbl.includes(kw))) return i;
    }
    // 2. Fallback berdasarkan ID huruf kolom (contoh: 'T', 'H', 'AB')
    if (fallbackId) {
        const idxById = cols.findIndex(c => (c.id || '').toUpperCase() === fallbackId.toUpperCase());
        if (idxById !== -1) return idxById;
    }
    return -1;
}

function setSearchLoading(isLoading) {
    const btn = document.getElementById('btnLacakPo');
    const icon = document.getElementById('btnLacakIcon');
    const txt = document.getElementById('btnLacakText');
    if (btn) btn.disabled = isLoading;
    if (icon) icon.textContent = isLoading ? '⏳' : '🔍';
    if (txt) txt.textContent = isLoading ? 'Melacak...' : 'Lacak';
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

    listEl.innerHTML = orders.map(o => {
        const isSel = selectedOrder && selectedOrder._key === o._key;
        const mainNum = o.poNum || o.prNum || '-';
        return `
        <button type="button" onclick="selectFromMatches('${escAttr(o._key)}')" class="w-full text-left py-2.5 px-2.5 ${isSel ? 'bg-blue-50/80' : 'hover:bg-slate-50'} rounded-lg flex items-center justify-between gap-3 transition cursor-pointer">
            <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                    <span class="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">${esc(o.entity)}</span>
                    <span class="font-mono font-bold text-blue-700 text-xs">${esc(mainNum)}</span>
                    ${o.qty ? `<span class="text-[10.5px] text-slate-400">Qty: ${esc(o.qty)}</span>` : ''}
                </div>
                <div class="text-xs font-semibold text-slate-800 truncate mt-0.5">${esc(o.product)}</div>
                <div class="text-[11px] text-slate-500 truncate">${esc(o.vendor || (o.pemohon ? 'Pemohon: ' + o.pemohon : '-'))}</div>
            </div>
            <span class="shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${o._badgeClass}">
                ${esc(o._statusLabel)}
            </span>
        </button>`;
    }).join('');

    setDisplay('trackingMultiMatchSection', 'block');
}

function selectFromMatches(orderKey) {
    const order = lastMatchedOrders.find(o => o._key === orderKey);
    if (!order) return;
    displaySingleOrderDetail(order, true);
    displayMultiMatchOptions(lastMatchedOrders, document.getElementById('multiMatchTitle')?.textContent || 'Item pesanan:');
}

// =====================================================
// LOGIKA TRACKING 5 TAHAP (PR -> PO -> PENGIRIMAN -> GUDANG -> HAND OVER)
// =====================================================
function normalizeKey(str) {
    return (str || '').toString().trim().toLowerCase().replace(/\s+/g, '');
}

function parseDateSafe(val) {
    if (!val) return null;
    const s = val.toString().trim();
    if (!s || s === '-' || s.toLowerCase().includes('belum')) return null;

    // DD/MM/YYYY atau DD-MM-YYYY (format utama di spreadsheet)
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
        const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
        return isNaN(d.getTime()) ? null : d;
    }

    // YYYY-MM-DD
    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) {
        const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
        return isNaN(d.getTime()) ? null : d;
    }

    const parsed = new Date(s);
    if (isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);
    return parsed;
}

function formatDateId(val) {
    if (!val || val === '-') return '-';
    const d = parseDateSafe(val);
    if (!d) return val.toString();
    return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function enrichOrderForTracking(order, index) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const hasHandOver = Boolean(order.handOverDate && order.handOverDate !== '-');
    const hasReceived = Boolean(order.receivedDate && order.receivedDate !== '-');
    const hasPo = Boolean(order.poNum && order.poNum !== '-');

    const estStr = (order.targetDoVendor && order.targetDoVendor !== '-')
        ? order.targetDoVendor
        : (order.dueDatePo && order.dueDatePo !== '-' ? order.dueDatePo : '');
    const estDateObj = parseDateSafe(estStr);
    const receivedDateObj = hasReceived ? parseDateSafe(order.receivedDate) : null;

    let state = 'process'; // 'handover' | 'delivered-ontime' | 'delivered-late' | 'overdue' | 'transit' | 'pr-only'
    let currentStep = 1; // 1=PR, 2=PO Terbit, 3=Pengiriman/Estimasi, 4=Diterima Gudang, 5=Hand Over
    let statusLabel = order.statusPesanan || 'Dalam Proses';
    let badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
    let delayDays = 0;
    let remainingDays = null;

    if (hasHandOver) {
        currentStep = 5;
        state = 'handover';
        statusLabel = 'Selesai · Hand Over';
        badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    } else if (hasReceived) {
        currentStep = 4;
        if (estDateObj && receivedDateObj) {
            delayDays = Math.round((receivedDateObj - estDateObj) / 86400000);
        }
        const isLatePredikat = (order.predikatDo || '').toLowerCase().includes('over');
        if (delayDays > 0 || isLatePredikat) {
            state = 'delivered-late';
            statusLabel = delayDays > 0 ? `Diterima Gudang (+${delayDays}h)` : 'Diterima Gudang (Over SLA)';
            badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
        } else {
            state = 'delivered-ontime';
            statusLabel = 'Diterima Gudang';
            badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
    } else if (hasPo) {
        if (estDateObj) {
            const diffToEst = Math.round((estDateObj - today) / 86400000);
            if (diffToEst < 0) {
                state = 'overdue';
                delayDays = Math.abs(diffToEst);
                currentStep = 3;
                statusLabel = `Terlambat ${delayDays} Hari`;
                badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
            } else {
                state = 'transit';
                remainingDays = diffToEst;
                currentStep = 3;
                statusLabel = diffToEst === 0 ? 'Dijadwalkan Tiba Hari Ini' : 'Dalam Pengiriman';
                badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
            }
        } else {
            state = 'transit';
            currentStep = (order.poSentDate || order.poConfirmedDate) ? 3 : 2;
            statusLabel = order.statusPesanan || 'PO Diproses';
            badgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
        }
    } else {
        state = 'pr-only';
        currentStep = 1;
        statusLabel = order.statusPesanan || 'Proses PR / RFQ';
        badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
    }

    return {
        ...order,
        _key: `${order.entity}__${order.poNum || order.prNum}__${index}`,
        _hasHandOver: hasHandOver,
        _hasReceived: hasReceived,
        _hasPo: hasPo,
        _estStr: estStr,
        _state: state,
        _currentStep: currentStep,
        _statusLabel: statusLabel,
        _badgeClass: badgeClass,
        _delayDays: delayDays,
        _remainingDays: remainingDays
    };
}

// =====================================================
// RENDER DETAIL TRACKING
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
        const icon = (order._hasHandOver || order._hasReceived)
            ? '✅'
            : (order._state === 'overdue' ? '🚨' : (order._hasPo ? '🚚' : '📝'));
        badgeEl.textContent = `${icon} ${order._statusLabel}`;
    }

    setText('detailEntityBadge', order.entity || 'ETOS');
    setText('detailPoNum', order.poNum || order.prNum || '-');
    setText('detailProduct', order.qty ? `${order.product} (${order.qty} unit)` : order.product);

    const vendorWrap = document.getElementById('detailVendorWrap');
    if (vendorWrap) {
        vendorWrap.style.display = order.vendor ? 'inline' : 'none';
        setText('detailVendor', order.vendor || '-');
    }

    const pemohonWrap = document.getElementById('detailPemohonWrap');
    if (pemohonWrap) {
        if (order.pemohon) {
            pemohonWrap.style.display = 'inline';
            const loc = [order.departemen, order.kantor].filter(Boolean).join(' · ');
            setText('detailPemohon', loc ? `${order.pemohon} (${loc})` : order.pemohon);
        } else {
            pemohonWrap.style.display = 'none';
        }
    }

    const prWrap = document.getElementById('detailPrWrap');
    if (prWrap) {
        if (order.prNum && order.poNum) {
            prWrap.style.display = 'inline';
            setText('detailPrNum', order.prNum);
        } else {
            prWrap.style.display = 'none';
        }
    }

    const waBtn = document.getElementById('btnFollowUpWa');
    if (waBtn) {
        waBtn.style.display = order._hasPo ? 'inline-flex' : 'none';
    }

    renderTrackingStepper(order);
    renderTrackingSummaryLine(order);
}

function renderTrackingStepper(order) {
    const container = document.getElementById('detailStepperContainer');
    if (!container) return;

    const poDateDisplay = order.poSentDate || order.poDate || order.poConfirmedDate || '';

    const steps = [
        {
            step: 1,
            icon: '📝',
            title: 'PR Dibuat',
            date: order.prDate ? formatDateId(order.prDate) : (order.prConfirmedDate ? formatDateId(order.prConfirmedDate) : '-')
        },
        {
            step: 2,
            icon: '📄',
            title: order._hasPo ? 'PO Terbit' : 'RFQ / PO',
            date: poDateDisplay ? formatDateId(poDateDisplay) : (order.quotationDate ? `Quot ${formatDateId(order.quotationDate)}` : 'Menunggu PO')
        },
        {
            step: 3,
            icon: '🚚',
            title: order._state === 'overdue' ? 'Pengiriman Terlambat' : 'Estimasi Tiba',
            date: order._estStr ? formatDateId(order._estStr) : (order._hasPo ? 'Proses Vendor' : '-')
        },
        {
            step: 4,
            icon: '📦',
            title: 'Diterima Gudang',
            date: order._hasReceived ? formatDateId(order.receivedDate) : 'Belum Diterima'
        },
        {
            step: 5,
            icon: '🤝',
            title: 'Hand Over',
            date: order._hasHandOver
                ? formatDateId(order.handOverDate)
                : (order.penerima && order._hasReceived ? `Ke ${order.penerima.split('\n')[0]}` : 'Belum Hand Over')
        }
    ];

    container.innerHTML = steps.map((st, idx) => {
        const isDone = order._hasHandOver
            ? true
            : (order._hasReceived ? st.step <= 4 : st.step < order._currentStep);
        const isCurrent = !order._hasHandOver && !order._hasReceived && st.step === order._currentStep;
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
            <div class="text-[10.5px] font-medium mt-0.5 ${isCurrent && order._state === 'overdue' ? 'text-rose-600' : 'text-slate-500'} truncate max-w-[115px]" title="${esc(st.date)}">${esc(st.date)}</div>
        </div>`;
    }).join('');
}

function renderTrackingSummaryLine(order) {
    const el = document.getElementById('detailSummaryLine');
    if (!el) return;

    const parts = [];
    if (order._hasHandOver) {
        parts.push(`<span class="text-emerald-700 font-semibold">✅ Sudah Hand Over pada ${formatDateId(order.handOverDate)}${order.penerima ? ` kepada ${esc(order.penerima.replace(/\n+/g, ', '))}` : ''}.</span>`);
    } else if (order._hasReceived) {
        parts.push(`<span class="text-emerald-700 font-semibold">📦 Barang sudah diterima gudang pada ${formatDateId(order.receivedDate)}${order.penerima ? ` (Penerima: ${esc(order.penerima.replace(/\n+/g, ', '))})` : ''}.</span>`);
    } else if (order._state === 'overdue') {
        parts.push(`<span class="text-rose-600 font-semibold">⚠️ Melewati target kedatangan (${order._delayDays} hari). Perlu follow-up ke vendor.</span>`);
    } else if (order._state === 'transit' && order._remainingDays !== null) {
        parts.push(`<span class="text-sky-700 font-semibold">${order._remainingDays === 0 ? '📍 Dijadwalkan tiba hari ini.' : `⏳ Estimasi tiba dalam ${order._remainingDays} hari lagi (${formatDateId(order._estStr)}).`}</span>`);
    } else if (order.statusPesanan) {
        parts.push(`<span class="text-indigo-700 font-semibold">📌 Status: ${esc(order.statusPesanan)}</span>`);
    }

    if (order.keterangan) {
        parts.push(`<span class="text-slate-600">Catatan: ${esc(order.keterangan)}</span>`);
    }

    el.innerHTML = parts.join('') || '<span class="text-slate-400">Data tercatat di sistem monitoring pengadaan.</span>';
}

// =====================================================
// CLIPBOARD & HELPERS
// =====================================================
function copyPoOrPr() {
    if (!selectedOrder) return;
    const val = selectedOrder.poNum || selectedOrder.prNum;
    if (!val) return;
    copyTextToClipboard(val, `Nomor "${val}" berhasil disalin.`);
}

function copyFollowUpMessage() {
    if (!selectedOrder) return;

    const statusInfo = selectedOrder._hasReceived
        ? `telah diterima pada ${formatDateId(selectedOrder.receivedDate)}`
        : (selectedOrder._state === 'overdue'
            ? `telah melewati target kedatangan (${formatDateId(selectedOrder._estStr)}, terlambat ${selectedOrder._delayDays} hari) dan belum diterima gudang`
            : (selectedOrder._estStr ? `memiliki target kedatangan pada ${formatDateId(selectedOrder._estStr)}` : 'sedang dalam proses'));

    const vendorName = selectedOrder.vendor || 'Vendor';
    const msg = `Halo Tim ${vendorName},\n\nKami dari PT Etos Kreatif Indonesia ingin menanyakan update pengiriman untuk:\n- No. PO: ${selectedOrder.poNum}\n- Barang/Jasa: ${selectedOrder.product}\n- Status saat ini: ${statusInfo}\n\nMohon informasinya mengenai posisi barang / estimasi pengiriman terbaru. Terima kasih.`;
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
