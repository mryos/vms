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
// QUERY GOOGLE SHEETS (GVIZ) PER NOMOR PO / PR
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

        const qNorm = normalizeKey(qClean);
        const exactMatches = allMatches.filter(o =>
            normalizeKey(o.poNum) === qNorm || normalizeKey(o.prNum) === qNorm
        );

        const matchesToUse = exactMatches.length > 0 ? exactMatches : allMatches;

        const uniqueOrderKeys = new Set(matchesToUse.map(o => `${o.entity}__${normalizeKey(o.poNum)}__${normalizeKey(o.prNum)}`));
        if (exactMatches.length === 0 && uniqueOrderKeys.size > 12) {
            showFeedback('🔎', 'Nomor Belum Spesifik', `Kata kunci "${queryRaw}" cocok dengan terlalu banyak pesanan. Mohon masukkan Nomor PO atau PR yang lebih lengkap.`);
            return;
        }

        lastMatchedOrders = matchesToUse.map((o, idx) => enrichOrderForTracking(o, idx));

        if (lastMatchedOrders.length === 1) {
            displaySingleOrderDetail(lastMatchedOrders[0], false);
        } else if (uniqueOrderKeys.size === 1) {
            displaySingleOrderDetail(lastMatchedOrders[0], true);
            displayMultiMatchOptions(
                lastMatchedOrders,
                `Pesanan ini memiliki ${lastMatchedOrders.length} item barang/jasa:`
            );
        } else {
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
        invoiceNo: findColIndex(cols, ['nomor invoice', 'nota', 'faktur'], 'AM'),
        invoiceDate: findColIndex(cols, ['tanggal invoice'], 'AN'),
        paidDate: findColIndex(cols, ['tanggal bayar'], 'AO'),
        paidStatus: findColIndex(cols, ['status bayar'], 'AP'),
        vendor: findColIndex(cols, ['vendor'], 'AS', ['target do', 'predikat do', 'sent to', 'approval']),
        penerima: findColIndex(cols, ['penerima'], 'AT'),
        vprNo: findColIndex(cols, ['nomor vpr'], 'AV'),
        keterangan: findColIndex(cols, ['keterangan'], 'AY'),
        handOverDate: findColIndex(cols, ['tanggal hand over', 'hand over'], 'AZ'),
        approvalBills: findColIndex(cols, ['approval vendor bills'], 'BA')
    };

    const getCellText = (row, idx) => {
        if (idx < 0 || !row.c || !row.c[idx]) return '';
        const cell = row.c[idx];
        if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
            return String(cell.f).trim();
        }
        if (cell.v === undefined || cell.v === null) return '';
        const raw = String(cell.v).trim();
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
            invoiceNo: getCellText(row, colIdx.invoiceNo),
            invoiceDate: getCellText(row, colIdx.invoiceDate),
            paidDate: getCellText(row, colIdx.paidDate),
            paidStatus: getCellText(row, colIdx.paidStatus),
            vendor: getCellText(row, colIdx.vendor),
            penerima: getCellText(row, colIdx.penerima),
            vprNo: getCellText(row, colIdx.vprNo),
            keterangan: getCellText(row, colIdx.keterangan),
            handOverDate: getCellText(row, colIdx.handOverDate),
            approvalBills: getCellText(row, colIdx.approvalBills)
        };
    });
}

function findColIndex(cols, keywords, fallbackId, excludeKeywords = []) {
    for (let i = 0; i < cols.length; i++) {
        const lbl = (cols[i].label || '').toLowerCase().trim();
        if (!lbl) continue;
        if (excludeKeywords.some(ex => lbl.includes(ex))) continue;
        if (keywords.some(kw => lbl.includes(kw))) return i;
    }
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
            <span class="shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${o._posBadgeClass}">
                ${esc(o._posShort)}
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
// LOGIKA TRACKING 6 TAHAP & POSISI DIVISI
// =====================================================
function normalizeKey(str) {
    return (str || '').toString().trim().toLowerCase().replace(/\s+/g, '');
}

function parseDateSafe(val) {
    if (!val) return null;
    const s = val.toString().trim();
    if (!s || s === '-' || s.toLowerCase().includes('belum')) return null;

    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
        const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
        return isNaN(d.getTime()) ? null : d;
    }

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

function isFilled(val) {
    return Boolean(val && val.toString().trim() !== '' && val.toString().trim() !== '-');
}

function enrichOrderForTracking(order, index) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const statusPesananLow = (order.statusPesanan || '').toLowerCase();
    const paidStatusLow = (order.paidStatus || '').toLowerCase();
    const poNumLow = (order.poNum || '').toLowerCase().trim();

    const isCancelled = statusPesananLow.includes('batal') || paidStatusLow.includes('batal');
    const hasPr = isFilled(order.prNum) || isFilled(order.prDate) || isFilled(order.prConfirmedDate);
    // Nomor PO yang diawali "RFQ" menandakan masih tahap RFQ, bukan PO final
    const isRfqOnly = poNumLow.startsWith('rfq');
    const hasPo = isFilled(order.poNum) && !isRfqOnly;

    const hasInvoice = isFilled(order.invoiceNo) || isFilled(order.invoiceDate) || isFilled(order.vprNo);
    const isPaid = paidStatusLow.includes('lunas') || paidStatusLow === 'n/a' || isFilled(order.paidDate);
    const hasReceived = isFilled(order.receivedDate) || statusPesananLow.includes('selesai realisasi');
    const hasHandOver = isFilled(order.handOverDate);

    const estStr = isFilled(order.targetDoVendor)
        ? order.targetDoVendor
        : (isFilled(order.dueDatePo) ? order.dueDatePo : '');
    const estDateObj = parseDateSafe(estStr);
    const receivedDateObj = isFilled(order.receivedDate) ? parseDateSafe(order.receivedDate) : null;

    let delayDays = 0;
    let remainingDays = null;
    if (hasReceived && estDateObj && receivedDateObj) {
        delayDays = Math.round((receivedDateObj - estDateObj) / 86400000);
    } else if (!hasReceived && estDateObj) {
        const diff = Math.round((estDateObj - today) / 86400000);
        if (diff < 0) delayDays = Math.abs(diff);
        else remainingDays = diff;
    }

    // Tentukan Posisi Divisi Saat Ini (Procurement / Vendor / Finance / Gudang / Selesai / Dibatalkan)
    let positionText = '📍 Posisi: Procurement';
    let posShort = 'Procurement';
    let posBadgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
    let statusSubText = order.statusPesanan || 'Dalam Proses';

    if (isCancelled) {
        positionText = '❌ Pesanan Dibatalkan';
        posShort = 'Dibatalkan';
        posBadgeClass = 'bg-slate-100 text-slate-600 border-slate-300';
        statusSubText = order.statusPesanan || 'Dibatalkan';
    } else if (hasReceived && isPaid) {
        if (hasHandOver) {
            positionText = '✅ Selesai · Barang & Pembayaran Beres';
            posShort = 'Selesai';
            posBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            statusSubText = `Hand Over ${formatDateId(order.handOverDate)}`;
        } else {
            positionText = '📦 Barang Diterima & Lunas (Siap Hand Over)';
            posShort = 'Siap Hand Over';
            posBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            statusSubText = isFilled(order.receivedDate) ? `Diterima ${formatDateId(order.receivedDate)}` : 'Selesai Realisasi';
        }
    } else if (hasReceived && !isPaid) {
        // Barang sudah datang, pembayaran belum selesai -> Posisi di FINANCE
        positionText = '💳 Posisi: Finance (Menunggu Pembayaran)';
        posShort = 'Di Finance';
        posBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
        statusSubText = hasInvoice
            ? (order.paidStatus ? `Status Bayar: ${order.paidStatus}` : 'Invoice sudah masuk')
            : 'Menunggu Invoice / VPR';
    } else if (!hasReceived && hasPo) {
        // PO sudah terbit, barang belum datang -> Vendor / Pengiriman (plus cek jika invoice belum dibayar di Finance)
        if (delayDays > 0) {
            positionText = hasInvoice && !isPaid
                ? `🚨 Posisi: Vendor (Terlambat ${delayDays}h) & Finance`
                : `🚨 Posisi: Vendor / Pengiriman (Terlambat ${delayDays}h)`;
            posShort = `Terlambat ${delayDays}h`;
            posBadgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
            statusSubText = `Est: ${formatDateId(estStr)}`;
        } else if (hasInvoice && !isPaid) {
            positionText = '🚚 Posisi: Vendor (Kirim) & Finance (Invoice)';
            posShort = 'Vendor & Finance';
            posBadgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
            statusSubText = estStr ? `Est tiba: ${formatDateId(estStr)}` : 'Menunggu kedatangan & bayar';
        } else {
            positionText = '🚚 Posisi: Vendor / Pengiriman';
            posShort = 'Pengiriman';
            posBadgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
            statusSubText = remainingDays !== null
                ? (remainingDays === 0 ? 'Dijadwalkan tiba hari ini' : `Estimasi tiba ${remainingDays} hari lagi`)
                : (isPaid ? 'Pembayaran Lunas · Menunggu Barang' : 'Menunggu kedatangan barang');
        }
    } else {
        // Belum ada PO final (baru PR / RFQ / Quotation) -> Posisi di PROCUREMENT
        positionText = '📝 Posisi: Procurement (Proses PR / PO)';
        posShort = 'Di Procurement';
        posBadgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
        statusSubText = isRfqOnly
            ? `Tahap RFQ (${order.poNum})`
            : (isFilled(order.quotationDate) ? 'Quotation diterima, proses PO' : (isFilled(order.rfqDate) ? 'Proses RFQ ke vendor' : (order.statusPesanan || 'Proses PR')));
    }

    return {
        ...order,
        _key: `${order.entity}__${order.poNum || order.prNum}__${index}`,
        _isCancelled: isCancelled,
        _hasPr: hasPr,
        _isRfqOnly: isRfqOnly,
        _hasPo: hasPo,
        _hasInvoice: hasInvoice,
        _isPaid: isPaid,
        _hasReceived: hasReceived,
        _hasHandOver: hasHandOver,
        _estStr: estStr,
        _delayDays: delayDays,
        _remainingDays: remainingDays,
        _positionText: positionText,
        _posShort: posShort,
        _posBadgeClass: posBadgeClass,
        _statusSubText: statusSubText
    };
}

// =====================================================
// RENDER DETAIL TRACKING 6 TAHAP
// =====================================================
function displaySingleOrderDetail(order, keepMultiMatchOpen) {
    selectedOrder = order;
    setDisplay('trackingFeedbackSection', 'none');
    if (!keepMultiMatchOpen) {
        setDisplay('trackingMultiMatchSection', 'none');
    }
    setDisplay('trackingDetailSection', 'block');

    const posEl = document.getElementById('detailPositionBadge');
    if (posEl) {
        posEl.className = `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${order._posBadgeClass}`;
        const isStillRunning = !order._isCancelled && !(order._hasReceived && order._isPaid && order._hasHandOver);
        if (isStillRunning) {
            const dotColor = order._delayDays > 0
                ? 'bg-rose-500'
                : (order._hasReceived && !order._isPaid ? 'bg-amber-500' : 'bg-blue-600');
            posEl.innerHTML = `
                <span class="relative flex h-2 w-2 shrink-0">
                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full ${dotColor} opacity-75"></span>
                    <span class="relative inline-flex rounded-full h-2 w-2 ${dotColor}"></span>
                </span>
                <span>${esc(order._positionText)}</span>`;
        } else {
            posEl.textContent = order._positionText;
        }
    }

    setText('detailEntityBadge', order.entity || 'ETOS');
    setText('detailPoNum', order.poNum || order.prNum || '-');
    setText('detailProduct', order.qty ? `${order.product} (${order.qty} unit)` : order.product);
    setText('detailStatusSubBadge', order._statusSubText);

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
        waBtn.style.display = (order._hasPo && !order._isCancelled && !order._hasReceived) ? 'inline-flex' : 'none';
    }

    renderTrackingStepper(order);
    renderTrackingSummaryLine(order);
}

function renderTrackingStepper(order) {
    const container = document.getElementById('detailStepperContainer');
    if (!container) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const poDateDisplay = order.poSentDate || order.poDate || order.poConfirmedDate || '';
    const prDateRaw = order.prDate || order.prConfirmedDate || '';

    // Evaluasi status tiap tahap secara independen (done / active / overdue / pending)
    const steps = [
        {
            icon: '📝',
            title: 'PR Dibuat',
            owner: 'Procurement',
            state: order._isCancelled ? 'cancelled' : (order._hasPr ? 'done' : 'active'),
            dateObj: parseDateSafe(prDateRaw),
            sub: order.prDate ? formatDateId(order.prDate) : (order.prNum || '-')
        },
        {
            icon: '📄',
            title: order._isRfqOnly ? 'Proses RFQ' : 'PO Dibuat',
            owner: 'Procurement',
            state: order._isCancelled ? 'cancelled' : (order._hasPo ? 'done' : (order._hasPr ? 'active' : 'pending')),
            dateObj: order._hasPo ? parseDateSafe(poDateDisplay) : null,
            sub: order._hasPo
                ? (poDateDisplay ? formatDateId(poDateDisplay) : order.poNum)
                : (order._isRfqOnly ? 'Tahap RFQ' : (order.rfqDate ? `RFQ ${formatDateId(order.rfqDate)}` : 'Menunggu'))
        },
        {
            icon: '🧾',
            title: 'Invoice Muncul',
            owner: 'Finance',
            state: order._isCancelled ? 'cancelled' : (order._hasInvoice ? 'done' : ((order._hasPo && order._hasReceived) ? 'active' : 'pending')),
            dateObj: order._hasInvoice ? parseDateSafe(order.invoiceDate) : null,
            sub: order._hasInvoice
                ? (order.invoiceDate ? formatDateId(order.invoiceDate) : (order.invoiceNo || order.vprNo))
                : 'Belum ada'
        },
        {
            icon: '💳',
            title: 'Invoice Dibayar',
            owner: 'Finance',
            state: order._isCancelled ? 'cancelled' : (order._isPaid ? 'done' : (order._hasInvoice ? 'active' : 'pending')),
            dateObj: order._isPaid ? parseDateSafe(order.paidDate) : null,
            sub: order._isPaid
                ? (order.paidDate ? formatDateId(order.paidDate) : (order.paidStatus || 'Lunas'))
                : (order.paidStatus || 'Menunggu')
        },
        {
            icon: '📦',
            title: 'Barang Diterima',
            owner: 'Gudang / Vendor',
            state: order._isCancelled
                ? 'cancelled'
                : (order._hasReceived ? 'done' : (order._hasPo ? (order._delayDays > 0 ? 'overdue' : 'active') : 'pending')),
            dateObj: order._hasReceived ? parseDateSafe(order.receivedDate) : null,
            sub: order._hasReceived
                ? (order.receivedDate ? formatDateId(order.receivedDate) : 'Selesai')
                : (order._estStr ? `Est: ${formatDateId(order._estStr)}` : 'Belum tiba')
        },
        {
            icon: '🤝',
            title: 'Hand Over',
            owner: 'User / Penerima',
            state: order._isCancelled ? 'cancelled' : (order._hasHandOver ? 'done' : (order._hasReceived ? 'active' : 'pending')),
            dateObj: order._hasHandOver ? parseDateSafe(order.handOverDate) : null,
            sub: order._hasHandOver
                ? formatDateId(order.handOverDate)
                : (order.penerima ? order.penerima.split('\n')[0] : 'Belum')
        }
    ];

    // Helper cari tanggal terakhir yang sudah selesai sebelum index tertentu
    const getLastCompletedDateBefore = (endIdx) => {
        for (let k = endIdx; k >= 0; k--) {
            if (steps[k].state === 'done' && steps[k].dateObj) {
                return steps[k].dateObj;
            }
        }
        return null;
    };

    container.innerHTML = steps.map((st, idx) => {
        const isLast = idx === steps.length - 1;
        const nextSt = !isLast ? steps[idx + 1] : null;
        const isCurrent = st.state === 'active' || st.state === 'overdue';
        const isNextCurrent = nextSt && (nextSt.state === 'active' || nextSt.state === 'overdue');

        // Hitung lama hari berjalan untuk tahap yang sedang aktif / overdue
        let runningDays = null;
        if (isCurrent) {
            const anchor = getLastCompletedDateBefore(idx - 1);
            if (anchor) {
                runningDays = Math.max(0, Math.round((today - anchor) / 86400000));
            }
        }

        // Garis penghubung + Pill selisih hari ke step berikutnya
        let lineHtml = '';
        if (!isLast && nextSt) {
            let lineColor = '#e2e8f0';
            let pillHtml = '';

            if (st.state === 'done' && nextSt.state === 'done') {
                lineColor = '#10b981';
                const anchorLeft = st.dateObj || getLastCompletedDateBefore(idx);
                if (anchorLeft && nextSt.dateObj) {
                    const diffDays = Math.round((nextSt.dateObj - anchorLeft) / 86400000);
                    const label = diffDays >= 0 ? `+${diffDays} hari` : `${diffDays} hari`;
                    pillHtml = `
                        <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs whitespace-nowrap">
                                ${label}
                            </span>
                        </div>`;
                }
            } else if (isNextCurrent) {
                const anchor = getLastCompletedDateBefore(idx);
                if (anchor) {
                    const runDiff = Math.max(0, Math.round((today - anchor) / 86400000));
                    const isLong = nextSt.state === 'overdue' || runDiff >= 7;
                    lineColor = isLong ? '#f59e0b' : '#2563eb';
                    const pillCls = nextSt.state === 'overdue'
                        ? 'bg-rose-100 text-rose-800 border-rose-300 font-extrabold'
                        : (runDiff >= 7
                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-extrabold'
                            : 'bg-blue-50 text-blue-700 border-blue-200 font-bold');
                    const prefix = (nextSt.state === 'overdue' || runDiff >= 7) ? '⏳ +' : '+';
                    pillHtml = `
                        <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] ${pillCls} border shadow-2xs whitespace-nowrap animate-pulse">
                                ${prefix}${runDiff} hari
                            </span>
                        </div>`;
                } else {
                    lineColor = nextSt.state === 'overdue' ? '#f43f5e' : '#3b82f6';
                }
            } else if (nextSt.state === 'done' && nextSt.dateObj) {
                // Jika step sebelumnya (st) dilewati tanpa status done, tapi sebelumnya lagi ada tanggal done
                const anchorLeft = getLastCompletedDateBefore(idx - 1);
                if (anchorLeft) {
                    lineColor = '#10b981';
                    const diffDays = Math.round((nextSt.dateObj - anchorLeft) / 86400000);
                    const label = diffDays >= 0 ? `+${diffDays} hari` : `${diffDays} hari`;
                    pillHtml = `
                        <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs whitespace-nowrap">
                                ${label}
                            </span>
                        </div>`;
                }
            }

            lineHtml = `
                <div class="absolute top-[16px] left-1/2 w-full h-[2.5px] z-0 pointer-events-none" style="background:${lineColor};">
                    ${pillHtml}
                </div>`;
        }

        // Node Circle (dengan efek kedap-kedip untuk status yang sedang berjalan)
        let nodeCircleHtml = '';
        let titleClass = 'text-slate-400';
        let ownerClass = 'bg-slate-100 text-slate-500';
        let subHtml = `<div class="text-[10px] font-medium mt-0.5 text-slate-500 truncate max-w-[110px]" title="${esc(st.sub)}">${esc(st.sub)}</div>`;

        if (st.state === 'done') {
            titleClass = 'text-slate-900';
            ownerClass = 'bg-emerald-50 text-emerald-700';
            nodeCircleHtml = `
                <div class="relative z-10 w-8 h-8 rounded-full bg-emerald-500 border-2 border-emerald-500 text-white flex items-center justify-center text-xs font-bold ring-4 ring-white shadow-2xs">
                    ✓
                </div>`;
        } else if (st.state === 'overdue') {
            titleClass = 'text-rose-700';
            ownerClass = 'bg-rose-50 text-rose-700';
            nodeCircleHtml = `
                <div class="relative z-10 w-8 h-8 flex items-center justify-center">
                    <span class="animate-ping absolute inline-flex h-8 w-8 rounded-full bg-rose-400 opacity-60"></span>
                    <div class="relative w-8 h-8 rounded-full bg-rose-600 border-2 border-white text-white flex items-center justify-center text-xs font-bold shadow-sm animate-pulse">
                        ${st.icon}
                    </div>
                </div>`;
            subHtml = `
                <div class="text-[10px] font-semibold mt-0.5 text-rose-600 truncate max-w-[110px]" title="${esc(st.sub)}">${esc(st.sub)}</div>
                ${runningDays !== null ? `<span class="mt-0.5 inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">Berjalan ${runningDays} hari</span>` : ''}`;
        } else if (st.state === 'active') {
            const isBottleneck = runningDays !== null && runningDays >= 7;
            titleClass = isBottleneck ? 'text-amber-700' : 'text-blue-700';
            ownerClass = isBottleneck ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-700';
            const pingBg = isBottleneck ? 'bg-amber-400' : 'bg-blue-400';
            const coreBg = isBottleneck ? 'bg-amber-500' : 'bg-blue-600';
            const badgeCls = isBottleneck
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-blue-50 text-blue-700 border-blue-200';

            nodeCircleHtml = `
                <div class="relative z-10 w-8 h-8 flex items-center justify-center">
                    <span class="animate-ping absolute inline-flex h-8 w-8 rounded-full ${pingBg} opacity-60"></span>
                    <div class="relative w-8 h-8 rounded-full ${coreBg} border-2 border-white text-white flex items-center justify-center text-xs font-bold shadow-sm animate-pulse">
                        ${st.icon}
                    </div>
                </div>`;
            subHtml = `
                <div class="text-[10px] font-medium mt-0.5 ${isBottleneck ? 'text-amber-700' : 'text-blue-600'} truncate max-w-[110px]" title="${esc(st.sub)}">${esc(st.sub)}</div>
                ${runningDays !== null ? `<span class="mt-0.5 inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold ${badgeCls} border animate-pulse">Berjalan ${runningDays} hari</span>` : '<span class="mt-0.5 inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">Sedang berjalan</span>'}`;
        } else if (st.state === 'cancelled') {
            titleClass = 'text-slate-400 line-through';
            nodeCircleHtml = `
                <div class="relative z-10 w-8 h-8 rounded-full bg-slate-100 border-2 border-slate-300 text-slate-400 flex items-center justify-center text-xs font-bold ring-4 ring-white">
                    ✕
                </div>`;
        } else {
            nodeCircleHtml = `
                <div class="relative z-10 w-8 h-8 rounded-full bg-white border-2 border-slate-200 text-slate-400 flex items-center justify-center text-xs font-bold ring-4 ring-white">
                    ${st.icon}
                </div>`;
        }

        return `
        <div class="flex-1 flex flex-col items-center text-center relative px-1.5">
            ${lineHtml}
            ${nodeCircleHtml}
            <div class="mt-1.5 text-[11px] font-bold leading-tight ${titleClass}">${esc(st.title)}</div>
            <span class="mt-0.5 px-1.5 py-0.2 rounded text-[9.5px] font-semibold ${ownerClass}">${esc(st.owner)}</span>
            ${subHtml}
        </div>`;
    }).join('');
}

function renderTrackingSummaryLine(order) {
    const el = document.getElementById('detailSummaryLine');
    if (!el) return;

    const tags = [];
    if (order.invoiceNo) tags.push(`<span>🧾 Inv: <strong class="font-mono text-slate-700">${esc(order.invoiceNo)}</strong></span>`);
    if (order.vprNo) tags.push(`<span>📄 VPR: <strong class="font-mono text-slate-700">${esc(order.vprNo)}</strong></span>`);
    if (order.paidStatus) {
        const pColor = order._isPaid ? 'text-emerald-700' : 'text-amber-700';
        tags.push(`<span>💳 Pembayaran: <strong class="${pColor}">${esc(order.paidStatus)}</strong></span>`);
    }
    if (order.penerima) tags.push(`<span>🙋 Penerima: <strong class="text-slate-700">${esc(order.penerima.replace(/\n+/g, ', '))}</strong></span>`);
    if (order.keterangan) tags.push(`<span>📝 Catatan: <strong class="text-slate-700">${esc(order.keterangan)}</strong></span>`);

    el.innerHTML = tags.length > 0
        ? `<div class="flex items-center gap-x-4 gap-y-1 flex-wrap">${tags.join('')}</div>`
        : '<span class="text-slate-400">Data tercatat di sistem monitoring pengadaan.</span>';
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

    const statusInfo = selectedOrder._delayDays > 0
        ? `telah melewati target kedatangan (${formatDateId(selectedOrder._estStr)}, terlambat ${selectedOrder._delayDays} hari) dan belum diterima gudang`
        : (selectedOrder._estStr ? `memiliki target kedatangan pada ${formatDateId(selectedOrder._estStr)}` : 'sedang dalam proses pengiriman');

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
