const SESSION_KEY  = "rmo_active_session_v1";
const FLEET_DB_KEY = "rmo_fleet_schedule_v1";
const LOGS_DB_KEY  = "rmo_activity_logs_v1";

const memStore = {};
const safeStorage = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return memStore[k] || null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } },
  remove(k) { try { localStorage.removeItem(k); } catch (e) { delete memStore[k]; } }
};

let currentUser = null;
let fleetUnits = [];
let activityLogs = [];

function isMotorItem(text) {
  const s = String(text || "").toUpperCase();
  return /\b(MOTOR|SCOOPY|BEAT|VARIO|NMAX|PCX|AEROX|VESPA|KLX|CRF|CB150|CBR)\b/.test(s);
}

function loadFleetDB() {
  try {
    const raw = safeStorage.get(FLEET_DB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Pastikan motor selalu dihilangkan
    fleetUnits = Array.isArray(parsed)
      ? parsed.filter(u => !isMotorItem(u.name) && !isMotorItem(u.category))
      : [];
  } catch (e) {
    fleetUnits = [];
  }
  return fleetUnits;
}

function saveFleetDB() {
  fleetUnits = fleetUnits.filter(u => !isMotorItem(u.name) && !isMotorItem(u.category));
  safeStorage.set(FLEET_DB_KEY, JSON.stringify(fleetUnits));
}

function loadLogsDB() {
  try {
    const raw = safeStorage.get(LOGS_DB_KEY);
    activityLogs = raw ? JSON.parse(raw) : [];
  } catch (e) {
    activityLogs = [];
  }
  return activityLogs;
}

function saveLogsDB() {
  safeStorage.set(LOGS_DB_KEY, JSON.stringify(activityLogs.slice(0, 100)));
}

// Konversi berbagai format tanggal Excel (Serial Number, YYYY-MM-DD, DD/MM/YYYY) ke YYYY-MM-DD
function parseExcelDateCell(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && val > 35000 && val < 70000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
  }
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, "0")}-${dmyMatch[1].padStart(2, "0")}`;
  }
  return null;
}

function classifyCellText(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt || /^(kancel|cancel|batal)/i.test(txt)) return null;
  if (/(bengkel|service|srv|body\s?repair|spooring|off|trouble|ganti\s?ban|slep|repair)/i.test(txt)) {
    return { status: "Bengkel", customer: txt, pic: "OP", duration: "Full Day", driverMode: "Lepas Kunci" };
  }
  if (/kontrak/i.test(txt)) {
    return { status: "Kontrak", customer: txt, pic: "Q", duration: "Full Day", driverMode: "Lepas Kunci" };
  }
  const picMatch = txt.match(/\(([QTGAR])\)/i);
  const pic = picMatch ? picMatch[1].toUpperCase() : "Q";
  const duration = /1\/2|½/i.test(txt) ? "1/2 Hari" : "Full Day";
  const driverMode = /(\+drv|driver|sopir)/i.test(txt) ? "+ Driver" : "Lepas Kunci";
  return { status: "Preorder", customer: txt, pic, duration, driverMode };
}

function detectCarCategory(unitName) {
  const u = unitName.toUpperCase();
  if (u.includes("HIACE")) return "HIACE / MINIBUS";
  if (u.includes("PAJERO") || u.includes("FORTUNER")) return "SUV PREMIUM";
  if (u.includes("INNOVA") || u.includes("REBORN") || u.includes("ZENIX")) return "MPV INNOVA";
  if (u.includes("AVANZA") || u.includes("XPANDER") || u.includes("ERTIGA")) return "MPV STANDAR";
  return "ARMADA MOBIL";
}

function importScheduleExcel(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (typeof XLSX === "undefined") {
    alert("Library Excel belum termuat. Pastikan terhubung ke internet lalu muat ulang halaman.");
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const wb = XLSX.read(e.target.result, { type: "array" });
      const targetSheets = wb.SheetNames.filter(name => !/master\s?data|akun/i.test(name));
      if (!targetSheets.length) {
        alert("Tidak ditemukan sheet jadwal di dalam file Excel.");
        return;
      }

      const unitMap = new Map();
      fleetUnits.forEach(u => unitMap.set(u.name.toUpperCase(), u));
      let earliestDate = null;
      let importedCount = 0;

      targetSheets.forEach(sheetName => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
        if (rows.length < 2) return;

        // Cari baris header tanggal (biasanya baris index 0 atau 1)
        let dateRowIdx = -1;
        let unitColIdx = 0;
        for (let r = 0; r < Math.min(5, rows.length); r++) {
          const validDates = rows[r].filter(c => parseExcelDateCell(c) !== null).length;
          if (validDates >= 3) {
            dateRowIdx = r;
            break;
          }
        }
        if (dateRowIdx === -1) return;

        // Cari kolom UNIT pada baris header di atasnya
        for (let r = 0; r <= dateRowIdx; r++) {
          const uIdx = rows[r].findIndex(c => String(c).trim().toUpperCase() === "UNIT");
          if (uIdx !== -1) { unitColIdx = uIdx; break; }
        }

        const colDates = rows[dateRowIdx].map(c => parseExcelDateCell(c));

        for (let r = dateRowIdx + 1; r < rows.length; r++) {
          const rawUnit = String(rows[r][unitColIdx] || "").trim();
          if (!rawUnit || /^(UNIT|ARMADA|MOBIL LUAR|MOTOR)$/i.test(rawUnit)) continue;
          if (isMotorItem(rawUnit)) continue; // Hilangkan semua unit motor

          const key = rawUnit.toUpperCase();
          if (!unitMap.has(key)) {
            unitMap.set(key, {
              id: `UNIT-${String(unitMap.size + 1).padStart(3, "0")}`,
              name: rawUnit,
              plate: "-",
              category: detectCarCategory(rawUnit),
              schedules: {}
            });
          }
          const unitObj = unitMap.get(key);

          for (let c = unitColIdx + 1; c < colDates.length; c++) {
            const isoDate = colDates[c];
            if (!isoDate) continue; // Lewati kolom kosong pemisah mingguan
            const cellVal = rows[r][c];
            const parsedOrder = classifyCellText(cellVal);
            if (parsedOrder) {
              if (!earliestDate || isoDate < earliestDate) earliestDate = isoDate;
              // Tentukan Dipakai vs Preorder berdasarkan hari ini
              const todayStr = typeof getTodayWIB === "function" ? getTodayWIB() : new Date().toISOString().slice(0, 10);
              if (parsedOrder.status === "Preorder" && isoDate <= todayStr) {
                parsedOrder.status = "Dipakai";
              }
              unitObj.schedules[isoDate] = parsedOrder;
              importedCount++;
            }
          }
        }
      });

      fleetUnits = Array.from(unitMap.values());
      saveFleetDB();

      // Otomatis geser tampilan Line Schedule ke tanggal pertama hasil import agar langsung muncul
      if (earliestDate && typeof setScheduleStartDate === "function") {
        setScheduleStartDate(earliestDate);
      }
      if (typeof renderAllViews === "function") renderAllViews();
      if (typeof pushToast === "function") {
        pushToast("Import Excel Berhasil", `${fleetUnits.length} unit mobil & ${importedCount} slot jadwal dimuat.`);
      }
    } catch (err) {
      alert("Gagal membaca file Excel: " + err.message);
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsArrayBuffer(file);
}

function exportScheduleExcel() {
  if (typeof XLSX === "undefined") {
    alert("Library Excel belum termuat.");
    return;
  }
  const dateSet = new Set();
  fleetUnits.forEach(u => Object.keys(u.schedules || {}).forEach(d => dateSet.add(d)));
  const sortedDates = Array.from(dateSet).sort();

  const rows = fleetUnits.map(u => {
    const row = { UNIT: u.name, PLAT: u.plate || "-", KATEGORI: u.category || "MOBIL" };
    sortedDates.forEach(d => {
      const s = u.schedules[d];
      row[d] = s ? `${s.customer} (${s.pic})` : "";
    });
    return row;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ UNIT: "", PLAT: "", KATEGORI: "" }]);
  XLSX.utils.book_append_sheet(wb, ws, "JADWAL_RMO_2026");
  XLSX.writeFile(wb, "JADWAL_RMO_2026_Armada.xlsx");
}