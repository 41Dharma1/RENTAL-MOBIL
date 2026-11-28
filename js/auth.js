async function sha256Text(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str.trim()));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function verifyEncryptedCredential(username, password) {
  if (typeof GITHUB_ENCRYPTED_USERS === "undefined") return null;
  const uHash = await sha256Text(username.toLowerCase());
  const pHash = await sha256Text(password);
  return GITHUB_ENCRYPTED_USERS.find(
    u => u.usernameHash === uHash && u.passwordHash === pHash
  ) || null;
}

function checkAuthGuard() {
  const authGate = document.getElementById("authGate");
  const appShell = document.getElementById("appShell");

  try {
    const sessRaw = sessionStorage.getItem(SESSION_KEY) || safeStorage.get(SESSION_KEY);
    if (!sessRaw) throw new Error("No session");
    const validUser = JSON.parse(sessRaw);
    if (!validUser || !validUser.username) throw new Error("Invalid session");

    currentUser = validUser;
    authGate.classList.add("hidden");
    appShell.classList.remove("hidden");

    document.getElementById("headerUserName").textContent = currentUser.fullname;
    document.getElementById("headerUserRole").textContent = currentUser.role;

    const isMaster = currentUser.role === "Master Aplikasi";

    // Bagian Admin: Database Akun dihilangkan sepenuhnya (tab navigasi + section view)
    const navAcc = document.getElementById("nav-accounts");
    const viewAcc = document.getElementById("view-accounts");
    if (navAcc) navAcc.style.display = isMaster ? "" : "none";
    if (viewAcc && !isMaster) viewAcc.classList.add("hidden");

    // Tombol kelola master armada khusus Master Aplikasi
    document.getElementById("btnAddUnit")?.classList.toggle("hidden", !isMaster);
    document.getElementById("btnClearUnits")?.classList.toggle("hidden", !isMaster);

    loadFleetDB();
    loadLogsDB();
    switchMainView("planning");
    if (typeof renderAllViews === "function") renderAllViews();
    if (isMaster) renderAccountsTable();
  } catch (e) {
    currentUser = null;
    appShell.classList.add("hidden");
    authGate.classList.remove("hidden");
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const usernameInput = document.getElementById("loginUsername").value.trim().toLowerCase();
  const passwordInput = document.getElementById("loginPassword").value;
  const alertBox = document.getElementById("loginAlert");

  const matched = await verifyEncryptedCredential(usernameInput, passwordInput);
  if (!matched) {
    if (alertBox) {
      alertBox.textContent = "Username atau Password salah (Hash SHA-256 tidak cocok).";
      alertBox.className = "text-xs p-3 rounded-xl border bg-rose-500/15 border-rose-500/40 text-rose-200";
      alertBox.classList.remove("hidden");
    }
    return;
  }

  const sessData = JSON.stringify({
    id: matched.id,
    fullname: matched.fullname,
    username: usernameInput,
    role: matched.role
  });

  try { sessionStorage.setItem(SESSION_KEY, sessData); } catch (e) {}
  safeStorage.set(SESSION_KEY, sessData);

  event.target.reset();
  if (alertBox) alertBox.classList.add("hidden");
  checkAuthGuard();
  if (typeof pushToast === "function") {
    pushToast("Login Berhasil", `Selamat datang, ${matched.fullname} (${matched.role}).`);
  }
}

function handleLogout() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  safeStorage.remove(SESSION_KEY);
  currentUser = null;
  checkAuthGuard();
}

function togglePassVisibility(inputId, btn) {
  const el = document.getElementById(inputId);
  if (!el) return;
  el.type = el.type === "password" ? "text" : "password";
  btn.textContent = el.type === "password" ? "Lihat" : "Tutup";
}

async function generateEncryptedAccountSnippet(event) {
  event.preventDefault();
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;

  const fullname = document.getElementById("accFullname").value.trim();
  const username = document.getElementById("accUsername").value.trim().toLowerCase();
  const password = document.getElementById("accPassword").value;
  const role     = document.getElementById("accRole").value;

  const existing = typeof GITHUB_ENCRYPTED_USERS !== "undefined" ? GITHUB_ENCRYPTED_USERS : [];
  const usernameHash = await sha256Text(username);
  const passwordHash = await sha256Text(password);

  const obj = {
    id: `USR-00${existing.length + 1}`,
    fullname,
    usernameHash,
    passwordHash,
    role
  };

  const outBox = document.getElementById("generatedHashBox");
  const outText = document.getElementById("generatedHashOutput");
  if (outBox && outText) {
    outText.value = JSON.stringify(obj, null, 2);
    outBox.classList.remove("hidden");
  }
}

function renderAccountsTable() {
  if (!currentUser || currentUser.role !== "Master Aplikasi") return;
  const tbody = document.getElementById("accountsTableBody");
  if (!tbody) return;

  const list = typeof GITHUB_ENCRYPTED_USERS !== "undefined" ? GITHUB_ENCRYPTED_USERS : [];
  tbody.innerHTML = list.map(u => `
    <tr class="hover:bg-slate-800/40">
      <td class="px-4 py-2.5 font-mono text-indigo-400">${u.id}</td>
      <td class="px-4 py-2.5 font-semibold text-white">${u.fullname}</td>
      <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded bg-slate-800 text-xs">${u.role}</span></td>
      <td class="px-4 py-2.5 font-mono text-[11px] text-slate-400">${u.usernameHash.slice(0, 18)}...</td>
      <td class="px-4 py-2.5 font-mono text-[11px] text-emerald-400">${u.passwordHash.slice(0, 18)}...</td>
    </tr>
  `).join("");

  const LOCAL_HASH_USERS_KEY = "rmo_registered_hashes_v1";

function getCombinedEncryptedUsers() {
  const baseUsers = typeof GITHUB_ENCRYPTED_USERS !== "undefined" ? GITHUB_ENCRYPTED_USERS : [];
  let localUsers = [];
  try {
    localUsers = JSON.parse(safeStorage.get(LOCAL_HASH_USERS_KEY) || "[]");
  } catch (e) {
    localUsers = [];
  }
  return [...baseUsers, ...localUsers];
}

async function verifyEncryptedCredential(username, password) {
  const uHash = await sha256Text(username.toLowerCase());
  const pHash = await sha256Text(password);
  return getCombinedEncryptedUsers().find(
    u => u.usernameHash === uHash && u.passwordHash === pHash
  ) || null;
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  document.getElementById("formLogin")?.classList.toggle("hidden", !isLogin);
  document.getElementById("formRegister")?.classList.toggle("hidden", isLogin);

  const loginBtn = document.getElementById("tabLoginBtn");
  const regBtn = document.getElementById("tabRegBtn");
  if (loginBtn && regBtn) {
    loginBtn.className = isLogin
      ? "py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white transition"
      : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
    regBtn.className = !isLogin
      ? "py-2 text-xs font-bold rounded-lg bg-emerald-600 text-white transition"
      : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const fullname = document.getElementById("regFullname").value.trim();
  const username = document.getElementById("regUsername").value.trim().toLowerCase();
  const role     = document.getElementById("regRole").value;
  const password = document.getElementById("regPassword").value;
  const confirm  = document.getElementById("regPasswordConfirm").value;
  const regAlert = document.getElementById("regAlert");

  if (password !== confirm) {
    regAlert.textContent = "Konfirmasi password tidak cocok.";
    regAlert.className = "text-xs p-3 rounded-xl border bg-rose-500/15 border-rose-500/40 text-rose-200";
    regAlert.classList.remove("hidden");
    return;
  }

  const usernameHash = await sha256Text(username);
  const passwordHash = await sha256Text(password);
  const allUsers = getCombinedEncryptedUsers();

  if (allUsers.some(u => u.usernameHash === usernameHash)) {
    regAlert.textContent = `Username "${username}" sudah terdaftar.`;
    regAlert.className = "text-xs p-3 rounded-xl border bg-rose-500/15 border-rose-500/40 text-rose-200";
    regAlert.classList.remove("hidden");
    return;
  }

  const newUser = {
    id: `USR-${String(allUsers.length + 1).padStart(3, "0")}`,
    fullname,
    usernameHash,
    passwordHash,
    role
  };

  const savedLocal = JSON.parse(safeStorage.get(LOCAL_HASH_USERS_KEY) || "[]");
  savedLocal.push(newUser);
  safeStorage.set(LOCAL_HASH_USERS_KEY, JSON.stringify(savedLocal));

  regAlert.classList.add("hidden");
  event.target.reset();
  switchAuthTab("login");
  document.getElementById("loginUsername").value = username;

  const loginAlert = document.getElementById("loginAlert");
  if (loginAlert) {
    loginAlert.textContent = `Registrasi berhasil untuk ${fullname} (${role}). Silakan masuk dengan password Anda.`;
    loginAlert.className = "text-xs p-3 rounded-xl border bg-emerald-500/15 border-emerald-500/40 text-emerald-200";
    loginAlert.classList.remove("hidden");
  }
}
}
