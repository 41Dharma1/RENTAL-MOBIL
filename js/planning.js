let viewStartDate = getTodayWIB();
const DAYS_VISIBLE = 14;

function getTodayWIB() {
  const now = new Date();
  const wib = new Date(now.getTime() + (7 * 3600 * 1000));
  return wib.toISOString().slice(0, 10);
}

function setScheduleStartDate(isoDate) {
  if (isoDate) {
    viewStartDate = isoDate;
    const picker = document.getElementById("jumpDateInput");
    if (picker) picker.value = isoDate;
  }
}

function addDaysISO(isoDate, days) {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function shiftScheduleDays(delta) {
  viewStartDate = addDaysISO(viewStartDate, delta);
  const picker = document.getElementById("jumpDateInput");
  if (picker) picker.value = viewStartDate;
  renderLineSchedule();
}

function jumpToToday() {
  setScheduleStartDate(getTodayWIB());
  renderLineSchedule();
}

function formatHeaderDate(isoDate) {
  const days = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const d = new Date(isoDate + "T00:00:00Z");
  return {
    dayName: days[d.getUTCDay()],
    dateLabel: `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`
  };
}

function getStatusStyle(status) {
  switch (status) {
    case "Dipakai":
      return { bg: "bg-amber-500/20 border border-amber-500/50 text-amber-200", label: "Dipakai" };
    case "Preorder":
      return { bg: "bg-sky-500/20 border border-sky-500/50 text-sky-200", label: "Preorder" };
    case "Kontrak":
      return { bg: "bg-purple-500/20 border border-purple-500/50 text-purple-200", label: "Kontrak" };
    case "Bengkel":
      return { bg: "bg-rose-500/20 border border-rose-500/50 text-rose-200", label: "Bengkel/OFF" };
    default:
      return { bg: "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300", label: "Tersedia" };
  }
}

function renderLineSchedule() {
  const thead = document.getElementById("scheduleTableHead");
  const tbody = document.getElementById("scheduleTableBody");
  const searchVal = (document.getElementById("searchUnitInput")?.value || "").toLowerCase();
  if (!thead || !tbody) return;

  const dates = [];
  for (let i = 0; i < DAYS_VISIBLE; i++) dates.push(addDaysISO(viewStartDate, i));
  const todayStr = getTodayWIB();

  // Header Tanggal
  thead.innerHTML = `
    <tr>
      <th class="schedule-corner-header px-3 py-2 text-left text-xs font-bold text-slate-300">
        UNIT MOBIL (${fleetUnits.length})
      </th>
      ${dates.map(d => {
        const { dayName, dateLabel } = formatHeaderDate(d);
        const isToday = d === todayStr;
        return `
          <th class="schedule-date-header text-center px-1 ${isToday ? "bg-indigo-950/80 text-indigo-300" : "text-slate-300"}">
            <div class="text-[10px] uppercase tracking-wider opacity-75">${dayName}</div>
            <div class="text-xs font-bold">${dateLabel}</div>
          </th>
        `;
      }).join("")}
    </tr>
  `;

  const filteredUnits = fleetUnits.filter(u =>
    u.name.toLowerCase().includes(searchVal) || (u.plate || "").toLowerCase().includes(searchVal)
  );

  if (!filteredUnits.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="${DAYS_VISIBLE + 1}" class="p-8 text-center text-xs text-slate-400">
          Belum ada unit mobil di jadwal. Silakan klik <strong>+ Tambah Unit Mobil</strong> atau <strong>Import Excel (.xlsx)</strong>.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filteredUnits.map(unit => `
    <tr>
      <td class="schedule-sticky-col px-3 py-2">
        <div class="font-bold text-xs text-white truncate" title="${unit.name}">${unit.name}</div>
        <div class="text-[10px] text-slate-400 truncate">${unit.plate || "-"} • ${unit.category || "MOBIL"}</div>
      </td>
      ${dates.map(d => {
        const order = unit.schedules?.[d];
        const st = getStatusStyle(order?.status);
        if (!order) {
          return `
            <td class="schedule-rect-cell">
              <div onclick="openAddScheduleModal('${unit.id}', '${d}')"
                class="schedule-rect-box ${st.bg}">
                <span class="font-semibold">Tersedia</span>
                <span class="text-[10px] opacity-75">+ Tambah</span>
              </div>
            </td>
          `;
        }
        return `
          <td class="schedule-rect-cell">
            <div onclick="openManageScheduleModal('${unit.id}', '${d}')"
              class="schedule-rect-box ${st.bg}" title="${order.customer} (${order.status})">
              <div class="font-bold truncate">${order.customer}</div>
              <div class="text-[10px] opacity-85 truncate">${order.status} • (${order.pic || "Q"})</div>
            </div>
          </td>
        `;
      }).join("")}
    </tr>
  `).join("");
}

// =========================================================================
// FITUR PENAMBAHAN JADWAL (BISA DARI TOMBOL ATAS MAUPUN KLIK SEL KOSONG)
// =========================================================================
function openAddScheduleModal(presetUnitId = "", presetDate = "") {
  const modal = document.getElementById("addScheduleModal");
  const unitSelect = document.getElementById("schedUnitId");
  if (!modal || !unitSelect) return;

  if (!fleetUnits.length) {
    alert("Tambahkan unit mobil terlebih dahulu sebelum mengisi jadwal.");
    return;
  }

  unitSelect.innerHTML = fleetUnits.map(u =>
    `<option value="${u.id}" ${u.id === presetUnitId ? "selected" : ""}>${u.name} (${u.plate || "-"})</option>`
  ).join("");

  const startDate = presetDate || viewStartDate || getTodayWIB();
  document.getElementById("schedStartDate").value = startDate;
  document.getElementById("schedEndDate").value = startDate;
  document.getElementById("schedCustomer").value = "";
  modal.classList.remove("hidden");
}

function closeAddScheduleModal() {
  document.getElementById("addScheduleModal")?.classList.add("hidden");
}

function submitNewSchedule(event) {
  event.preventDefault();
  const unitId     = document.getElementById("schedUnitId").value;
  const startDate  = document.getElementById("schedStartDate").value;
  const endDate    = document.getElementById("schedEndDate").value;
  const customer   = document.getElementById("schedCustomer").value.trim();
  const status     = document.getElementById("schedStatus").value;
  const pic        = document.getElementById("schedPic").value;
  const duration   = document.getElementById("schedDuration").value;
  const driverMode = document.getElementById("schedDriver").value;

  if (endDate < startDate) {
    alert("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
    return;
  }

  const unit = fleetUnits.find(u => u.id === unitId);
  if (!unit) return;
  if (!unit.schedules) unit.schedules = {};

  // Kumpulkan semua tanggal dalam rentang & cek anti-bentrok
  const targetDates = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    if (unit.schedules[cursor]) {
      alert(`Bentrok jadwal pada tanggal ${cursor}! Unit ${unit.name} sudah terisi oleh "${unit.schedules[cursor].customer}" (${unit.schedules[cursor].status}).`);
      return;
    }
    targetDates.push(cursor);
    cursor = addDaysISO(cursor, 1);
  }

  targetDates.forEach(d => {
    unit.schedules[d] = { status, customer, pic, duration, driverMode };
  });

  saveFleetDB();
  setScheduleStartDate(startDate);
  closeAddScheduleModal();
  renderAllViews();
  pushToast("Jadwal Ditambahkan", `${unit.name} • ${customer} (${startDate} s/d ${endDate})`);
}

// =========================================================================
// KELOLA / RESCHEDULE / CANCEL JADWAL YANG SUDAH TERISI
// =========================================================================
function openManageScheduleModal(unitId, dateIso) {
  const unit = fleetUnits.find(u => u.id === unitId);
  const order = unit?.schedules?.[dateIso];
  if (!unit || !order) return;

  document.getElementById("editSchedUnitId").value = unitId;
  document.getElementById("editSchedOldDate").value = dateIso;
  document.getElementById("editSchedInfo").textContent = `${unit.name} • Tanggal ${dateIso}`;
  document.getElementById("editSchedCustomer").value = order.customer;
  document.getElementById("editSchedStatus").value = order.status;
  document.getElementById("editSchedNewDate").value = dateIso;
  document.getElementById("manageScheduleModal").classList.remove("hidden");
}

function closeManageScheduleModal() {
  document.getElementById("manageScheduleModal")?.classList.add("hidden");
}

function saveEditedSchedule(event) {
  event.preventDefault();
  const unitId   = document.getElementById("editSchedUnitId").value;
  const oldDate  = document.getElementById("editSchedOldDate").value;
  const newDate  = document.getElementById("editSchedNewDate").value;
  const customer = document.getElementById("editSchedCustomer").value.trim();
  const status   = document.getElementById("editSchedStatus").value;

  const unit = fleetUnits.find(u => u.id === unitId);
  if (!unit || !unit.schedules?.[oldDate]) return;

  if (newDate !== oldDate && unit.schedules[newDate]) {
    alert(`Gagal Reschedule: Tanggal ${newDate} pada ${unit.name} sudah terisi oleh ${unit.schedules[newDate].customer}.`);
    return;
  }

  const prevData = { ...unit.schedules[oldDate], customer, status };
  delete unit.schedules[oldDate];
  unit.schedules[newDate] = prevData;

  saveFleetDB();
  closeManageScheduleModal();
  renderAllViews();
  pushToast("Jadwal Diperbarui", `${unit.name}: ${oldDate} → ${newDate} (${status})`);
}

function cancelSelectedSchedule() {
  const unitId  = document.getElementById("editSchedUnitId").value;
  const oldDate = document.getElementById("editSchedOldDate").value;
  const unit = fleetUnits.find(u => u.id === unitId);
  if (!unit || !unit.schedules?.[oldDate]) return;

  const removedName = unit.schedules[oldDate].customer;
  delete unit.schedules[oldDate];
  saveFleetDB();
  closeManageScheduleModal();
  renderAllViews();
  pushToast("Jadwal Dibatalkan", `Slot ${unit.name} tanggal ${oldDate} (${removedName}) kembali Tersedia.`);
}