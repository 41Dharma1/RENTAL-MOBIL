// =========================================================================
// REKAPAN DASHBOARD, MANAJEMEN UNIT ARMADA & NOTIFIKASI REAL-TIME
// =========================================================================
function switchMainView(view) {
  // Blokir akses Admin ke Database Akun
  if (view === "accounts" && (!currentUser || currentUser.role !== "Master Aplikasi")) {
    alert("Akses ditolak! Database Akun hanya untuk Master Aplikasi.");
    return;
  }

  ["planning", "dashboard", "accounts"].forEach(v => {
    const viewEl = document.getElementById(`view-${v}`);
    const navEl  = document.getElementById(`nav-${v}`);
    if (viewEl) viewEl.classList.toggle("hidden", v !== view);
    if (navEl) {
      navEl.className = v === view
        ? "px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
        : "px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white";
    }
  });

  if (view === "planning") renderTimelineStream();
  if (view === "dashboard") renderDashboard();
  if (view === "accounts") renderAccountsTable();
}

function renderDashboard() {
  const simTodayIso = getSimTodayIso();
  const isMaster = currentUser && currentUser.role === "Master Aplikasi";
  let booked = 0, avail = 0, maint = 0;

  const wrapper = document.getElementById("dashboardTableWrapper");
  if (fleetData.length === 0) {
    document.getElementById("kpiTotal").textContent = "0";
    document.getElementById("kpiBooked").textContent = "0";
    document.getElementById("kpiAvailable").textContent = "0";
    document.getElementById("kpiMaintenance").textContent = "0";
    wrapper.innerHTML = `<div class="p-8 text-center text-xs text-slate-400">Belum ada unit armada yang didaftarkan.</div>`;
    return;
  }

  let rowsHtml = "";
  fleetData.forEach(u => {
    const todayRaw = u.sched[simTodayIso] || "";
    const todaySt  = classifyScheduleRealTime(todayRaw, simTodayIso, simTodayIso, simTodayIso);
    if (todaySt.code === "AVAILABLE") avail++;
    else if (todaySt.code === "MAINTENANCE") maint++;
    else booked++;

    const blocks = buildContinuousBlocks(u);
    const activeSummary = blocks.length
      ? blocks.map(b => `${b.startDate.slice(5)} s/d ${b.endDate.slice(5)}: ${b.raw}`).join(" | ")
      : "Belum ada jadwal";

    rowsHtml += `<tr>
      <td class="px-4 py-2.5 font-mono text-slate-400">${u.id}</td>
      <td class="px-4 py-2.5 font-semibold text-white">${u.name}</td>
      <td class="px-4 py-2.5">${u.category}</td>
      <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300">${todaySt.badge}</span></td>
      <td class="px-4 py-2.5 text-amber-300 font-semibold">${blocks.length} order</td>
      <td class="px-4 py-2.5 text-slate-300 truncate max-w-xs">${activeSummary}</td>
      <td class="px-4 py-2.5 text-right space-x-1">
        ${isMaster ? `
          <button onclick="openUnitModal('${u.id}')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-[11px]">Edit</button>
          <button onclick="deleteUnit('${u.id}')" class="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white text-[11px]">Hapus</button>
        ` : "-"}
      </td>
    </tr>`;
  });

  document.getElementById("kpiTotal").textContent = fleetData.length;
  document.getElementById("kpiBooked").textContent = booked;
  document.getElementById("kpiAvailable").textContent = avail;
  document.getElementById("kpiMaintenance").textContent = maint;

  wrapper.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-slate-950 text-slate-400 uppercase text-[11px]">
        <tr>
          <th class="px-4 py-3">Kode</th>
          <th class="px-4 py-3">Unit Armada</th>
          <th class="px-4 py-3">Kategori</th>
          <th class="px-4 py-3">Status Hari Ini</th>
          <th class="px-4 py-3">Total Order</th>
          <th class="px-4 py-3">Rincian Jadwal</th>
          <th class="px-4 py-3 text-right">Aksi</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-800">${rowsHtml}</tbody>
    </table>`;
}

function openUnitModal(unitId = null) {
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;
  document.getElementById("editUnitId").value = unitId || "";
  if (unitId) {
    const u = fleetData.find(x => x.id === unitId);
    document.getElementById("unitModalTitle").textContent = `Edit Unit: ${u.name}`;
    document.getElementById("unitNameInput").value = u.name;
    document.getElementById("unitCatInput").value = u.category;
  } else {
    document.getElementById("unitModalTitle").textContent = "Tambah Unit Armada Baru";
    document.getElementById("unitNameInput").value = "";
  }
  document.getElementById("unitModal").classList.remove("hidden");
}

function submitUnitForm(event) {
  event.preventDefault();
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;

  const id   = document.getElementById("editUnitId").value;
  const name = document.getElementById("unitNameInput").value.trim();
  const cat  = document.getElementById("unitCatInput").value;

  if (id) {
    const u = fleetData.find(x => x.id === id);
    const old = u.name;
    u.name = name;
    u.category = cat;
    pushToast("Perubahan Unit", `${old} → ${name} (${cat})`);
  } else {
    const newId = `U${String(fleetData.length + 1).padStart(2, "0")}`;
    fleetData.push({ id: newId, name, category: cat, sched: {} });
    pushToast("Unit Ditambahkan", `${newId} — ${name} (${cat})`);
  }

  saveFleetDB(fleetData);
  closeModal("unitModal");
  renderTimelineStream();
  renderDashboard();
}

function deleteUnit(unitId) {
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;
  const u = fleetData.find(x => x.id === unitId);
  if (!u || !confirm(`Hapus unit "${u.name}" beserta seluruh jadwalnya?`)) return;

  fleetData = fleetData.filter(x => x.id !== unitId);
  saveFleetDB(fleetData);
  renderTimelineStream();
  renderDashboard();
  pushToast("Unit Dihapus", `Unit ${u.name} dihapus dari daftar.`);
}

function clearAllUnits() {
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;
  if (!confirm("Kosongkan seluruh unit armada dan jadwal?")) return;
  fleetData = [];
  saveFleetDB(fleetData);
  renderTimelineStream();
  renderDashboard();
  pushToast("Data Dikosongkan", "Seluruh unit armada dan jadwal telah dikosongkan.");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function toggleNotifDrawer() {
  document.getElementById("notifDrawer").classList.toggle("hidden");
}

function pushToast(title, detail) {
  const time  = new Date().toLocaleTimeString("id-ID");
  const actor = currentUser ? `${currentUser.username} (${currentUser.role})` : "Sistem";
  activityLogs.unshift({ time, actor, title, detail });

  const badge = document.getElementById("notifBadge");
  badge.textContent = activityLogs.length;
  badge.classList.remove("hidden");

  document.getElementById("notifLogList").innerHTML = activityLogs.map(x => `
    <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
      <div class="flex justify-between text-[10px] text-slate-400"><span>${x.actor}</span><span>${x.time}</span></div>
      <div class="font-semibold text-indigo-300">${x.title}</div>
      <div class="text-slate-300">${x.detail}</div>
    </div>`).join("");

  const toast = document.createElement("div");
  toast.className = "pointer-events-auto bg-slate-900 border border-indigo-500/50 rounded-xl p-3.5 shadow-2xl text-xs";
  toast.innerHTML = `<div class="font-bold text-indigo-400">${title}</div><div class="text-slate-200 mt-0.5">${detail}</div>`;
  document.getElementById("toastContainer").appendChild(toast);
  setTimeout(() => toast.remove(), 4500);
}

window.addEventListener("DOMContentLoaded", () => {
  fleetData = getFleetDB();
  checkAuthGuard();
});