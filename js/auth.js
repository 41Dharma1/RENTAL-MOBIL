// =========================================================================
// 1. MESIN ENKRIPSI SHA-256 & GABUNGAN AKUN (1 MASTER SEKALI + ADMIN)
// =========================================================================
const LOCAL_HASH_USERS_KEY = "rmo_registered_hashes_v1";

async function sha256Text(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str.trim()));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function getCombinedEncryptedUsers() {
  const baseUsers = typeof GITHUB_ENCRYPTED_USERS !== "undefined" ? GITHUB_ENCRYPTED_USERS : [];
  let localUsers = [];
  try {
    const raw = typeof safeStorage !== "undefined"
      ? safeStorage.get(LOCAL_HASH_USERS_KEY)
      : localStorage.getItem(LOCAL_HASH_USERS_KEY);
    localUsers = raw ? JSON.parse(raw) : [];
  } catch (e) {
    localUsers = [];
  }
  return [...baseUsers, ...localUsers];
}

function hasExistingMasterAccount() {
  return getCombinedEncryptedUsers().some(u => u.role === "Master Aplikasi");
}

async function verifyEncryptedCredential(username, password) {
  const uHash = await sha256Text(username.toLowerCase());
  const pHash = await sha256Text(password);
  return getCombinedEncryptedUsers().find(
    u => u.usernameHash === uHash && u.passwordHash === pHash
  ) || null;
}

// =========================================================================
// 2. KONTROL GERBANG MASUK (MASTER SEKALI SAJA vs LOGIN & REGISTRASI ADMIN)
// =========================================================================
function refreshAuthGateState() {
  const masterExists = hasExistingMasterAccount();
  const masterOnceForm = document.getElementById("formMasterOnce");
  const standardBox    = document.getElementById("standardAuthBox");
  const subtitle       = document.getElementById("authSubtitle");

  if (masterOnceForm) masterOnceForm.classList.toggle("hidden", masterExists);
  if (standardBox) standardBox.classList.toggle("hidden", !masterExists);
  if (subtitle) {
    subtitle.textContent = masterExists
      ? "Masuk atau Registrasi akun Admin"
      : "Aktivasi Satu Kali: Buat 1 akun Master Admin";
  }
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  document.getElementById("formLogin")?.classList.toggle("hidden", !isLogin);
  document.getElementById("formRegister")?.classList.toggle("hidden", isLogin);

  const loginBtn = document.getElementById("tabLoginBtn");
  const regBtn   = document.getElementById("tabRegBtn");
  if (loginBtn && regBtn) {
    loginBtn.className = isLogin
      ? "py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white shadow transition"
      : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
    regBtn.className = !isLogin
      ? "py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white shadow transition"
      : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
  }
}

function showAuthAlert(elId, msg, type = "error") {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = msg;
  el.className = type === "success"
    ? "text-xs p-3 rounded-xl border bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
    : "text-xs p-3 rounded-xl border bg-rose-500/15 border-rose-500/40 text-rose-200";
  el.classList.remove("hidden");
}

// =========================================================================
// 3. AKTIVASI MASTER ADMIN SEKALI SAJA (JIKA BELUM ADA MASTER)
// =========================================================================
async function handleMasterOnceSetup(event) {
  event.preventDefault();
  if (hasExistingMasterAccount()) {
    refreshAuthGateState();
    return;
  }

  const fullname = document.getElementById("masterOnceName").value.trim();
  const username = document.getElementById("masterOnceUser").value.trim().toLowerCase();
  const password = document.getElementById("masterOncePass").value;

  const usernameHash = await sha256Text(username);
  const passwordHash = await sha256Text(password);

  const masterObj = {
    id: "USR-001",
    fullname,
    usernameHash,
    passwordHash,
    role: "Master Aplikasi"
  };

  let savedLocal = [];
  try {
    const raw = typeof safeStorage !== "undefined"
      ? safeStorage.get(LOCAL_HASH_USERS_KEY)
      : localStorage.getItem(LOCAL_HASH_USERS_KEY);
    savedLocal = raw ? JSON.parse(raw) : [];
  } catch (e) {
    savedLocal = [];
  }
  savedLocal.push(masterObj);

  if (typeof safeStorage !== "undefined") {
    safeStorage.set(LOCAL_HASH_USERS_KEY, JSON.stringify(savedLocal));
  } else {
    localStorage.setItem(LOCAL_HASH_USERS_KEY, JSON.stringify(savedLocal));
  }

  event.target.reset();
  refreshAuthGateState();
  switchAuthTab("login");
  document.getElementById("loginUsername").value = username;
  showAuthAlert("loginAlert", `Akun Master Admin "${fullname}" aktif. Pendaftaran Master kini dikunci permanen.`, "success");
}

// =========================================================================
// 4. REGISTRASI AKUN BARU (DIKUNCI HANYA UNTUK PERAN ADMIN)
// =========================================================================
async function handleRegister(event) {
  event.preventDefault();
  const fullname = document.getElementById("regFullname").value.trim();
  const username = document.getElementById("regUsername").value.trim().toLowerCase();
  const password = document.getElementById("regPassword").value;
  const confirm  = document.getElementById("regPasswordConfirm").value;

  // Peran dikunci mutlak hanya Admin
  const role = "Admin";

  if (password !== confirm) {
    showAuthAlert("regAlert", "Konfirmasi password tidak cocok.");
    return;
  }

  const allUsers = getCombinedEncryptedUsers();
  const adminCount = allUsers.filter(u => u.role === "Admin").length;
  if (adminCount >= 4) {
    showAuthAlert("regAlert", "Kuota Admin sudah penuh (maksimal 4 akun Admin).");
    return;
  }

  const usernameHash = await sha256Text(username);
  const passwordHash = await sha256Text(password);

  if (allUsers.some(u => u.usernameHash === usernameHash)) {
    showAuthAlert("regAlert", `Username "${username}" sudah terdaftar.`);
    return;
  }

  const newUser = {
    id: `USR-${String(allUsers.length + 1).padStart(3, "0")}`,
    fullname,
    usernameHash,
    passwordHash,
    role
  };

  let savedLocal = [];
  try {
    const raw = typeof safeStorage !== "undefined"
      ? safeStorage.get(LOCAL_HASH_USERS_KEY)
      : localStorage.getItem(LOCAL_HASH_USERS_KEY);
    savedLocal = raw ? JSON.parse(raw) : [];
  } catch (e) {
    savedLocal = [];
  }
  savedLocal.push(newUser);

  if (typeof safeStorage !== "undefined") {
    safeStorage.set(LOCAL_HASH_USERS_KEY, JSON.stringify(savedLocal));
  } else {
    localStorage.setItem(LOCAL_HASH_USERS_KEY, JSON.stringify(savedLocal));
  }

  document.getElementById("regAlert")?.classList.add("hidden");
  event.target.reset();
  switchAuthTab("login");
  document.getElementById("loginUsername").value = username;
  showAuthAlert("loginAlert", `Registrasi Admin berhasil untuk ${fullname}. Silakan masuk.`, "success");
}

// =========================================================================
// 5. HANDLER LOGIN & AUTH GUARD (PEMISAHAN HAK AKSES MASTER VS ADMIN)
// =========================================================================
async function handleLogin(event) {
  event.preventDefault();
  const usernameInput = document.getElementById("loginUsername").value.trim().toLowerCase();
  const passwordInput = document.getElementById("loginPassword").value;

  const matched = await verifyEncryptedCredential(usernameInput, passwordInput);
  if (!matched) {
    showAuthAlert("loginAlert", "Username atau Password salah ");
    return;
  }

  const sessKey = typeof SESSION_KEY !== "undefined" ? SESSION_KEY : "rmo_active_session_v1";
  const sessData = JSON.stringify({
    id: matched.id,
    fullname: matched.fullname,
    username: usernameInput,
    role: matched.role
  });

  try { sessionStorage.setItem(sessKey, sessData); } catch (e) {}
  if (typeof safeStorage !== "undefined") safeStorage.set(sessKey, sessData);

  event.target.reset();
  document.getElementById("loginAlert")?.classList.add("hidden");
  checkAuthGuard();
  if (typeof pushToast === "function") {
    pushToast("Login Berhasil", `Selamat datang, ${matched.fullname} (${matched.role}).`);
  }
}

function checkAuthGuard() {
  const authGate = document.getElementById("authGate");
  const appShell = document.getElementById("appShell");
  const sessKey  = typeof SESSION_KEY !== "undefined" ? SESSION_KEY : "rmo_active_session_v1";

  try {
    const sessRaw = sessionStorage.getItem(sessKey) ||
      (typeof safeStorage !== "undefined" ? safeStorage.get(sessKey) : null);
    if (!sessRaw) throw new Error("No session");

    const validUser = JSON.parse(sessRaw);
    if (!validUser || !validUser.username) throw new Error("Invalid session");

    if (typeof currentUser !== "undefined") currentUser = validUser;
    authGate.classList.add("hidden");
    appShell.classList.remove("hidden");

    document.getElementById("headerUserName").textContent = validUser.fullname;
    document.getElementById("headerUserRole").textContent = validUser.role;

    const isMaster = validUser.role === "Master Aplikasi";

    // Bagian Admin: Database Akun dihilangkan sepenuhnya
    const navAcc  = document.getElementById("nav-accounts");
    const viewAcc = document.getElementById("view-accounts");
    if (navAcc) navAcc.style.display = isMaster ? "" : "none";
    if (viewAcc && !isMaster) viewAcc.classList.add("hidden");

    // Tombol kelola master unit armada khusus Master Aplikasi
    document.getElementById("btnAddUnit")?.classList.toggle("hidden", !isMaster);
    document.getElementById("btnClearUnits")?.classList.toggle("hidden", !isMaster);

    if (typeof loadFleetDB === "function") loadFleetDB();
    if (typeof loadLogsDB === "function") loadLogsDB();
    if (typeof switchMainView === "function") switchMainView("planning");
    if (typeof renderAllViews === "function") renderAllViews();
    if (isMaster) renderAccountsTable();
  } catch (e) {
    if (typeof currentUser !== "undefined") currentUser = null;
    appShell.classList.add("hidden");
    authGate.classList.remove("hidden");
    refreshAuthGateState();
    switchAuthTab("login");
  }
}

function handleLogout() {
  const sessKey = typeof SESSION_KEY !== "undefined" ? SESSION_KEY : "rmo_active_session_v1";
  try { sessionStorage.removeItem(sessKey); } catch (e) {}
  if (typeof safeStorage !== "undefined") safeStorage.remove(sessKey);
  if (typeof currentUser !== "undefined") currentUser = null;
  checkAuthGuard();
}

function togglePassVisibility(inputId, btn) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.type = el.type === "password" ? "text" : "password";
  btn.textContent = el.type === "password" ? "Lihat" : "Tutup";
}

// =========================================================================
// 6. PANEL KHUSUS MASTER APLIKASI (HANYA BISA MEMBUAT HASH ADMIN)
// =========================================================================
async function generateEncryptedAccountSnippet(event) {
  event.preventDefault();
  const validMaster = typeof currentUser !== "undefined" && currentUser?.role === "Master Aplikasi";
  if (!validMaster) return;

  const fullname = document.getElementById("accFullname").value.trim();
  const username = document.getElementById("accUsername").value.trim().toLowerCase();
  const password = document.getElementById("accPassword").value;
  const role     = "Admin"; // Master sudah terkunci hanya 1 akun

  const existing = getCombinedEncryptedUsers();
  const usernameHash = await sha256Text(username);
  const passwordHash = await sha256Text(password);

  const obj = {
    id: `USR-${String(existing.length + 1).padStart(3, "0")}`,
    fullname,
    usernameHash,
    passwordHash,
    role
  };

  const outBox  = document.getElementById("generatedHashBox");
  const outText = document.getElementById("generatedHashOutput");
  if (outBox && outText) {
    outText.value = JSON.stringify(obj, null, 2);
    outBox.classList.remove("hidden");
  }
}

function clearLocalRegisteredUsers() {
  if (!confirm("Hapus seluruh akun Admin tambahan hasil registrasi lokal di browser ini?")) return;
  if (typeof safeStorage !== "undefined") safeStorage.remove(LOCAL_HASH_USERS_KEY);
  localStorage.removeItem(LOCAL_HASH_USERS_KEY);
  renderAccountsTable();
}

function renderAccountsTable() {
  const tbody = document.getElementById("accountsTableBody");
  if (!tbody) return;

  const list = getCombinedEncryptedUsers();
  tbody.innerHTML = list.map(u => `
    <tr class="hover:bg-slate-800/40">
      <td class="px-4 py-2.5 font-mono text-indigo-400">${u.id}</td>
      <td class="px-4 py-2.5 font-semibold text-white">${u.fullname}</td>
      <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded bg-slate-800 text-xs">${u.role}</span></td>
      <td class="px-4 py-2.5 font-mono text-[11px] text-slate-400">${u.usernameHash.slice(0, 18)}...</td>
      <td class="px-4 py-2.5 font-mono text-[11px] text-emerald-400">${u.passwordHash.slice(0, 18)}...</td>
    </tr>
  `).join("");
}
