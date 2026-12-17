// ===== 좌측 메뉴: 여기서 라벨/동작을 바꾸세요 =====
// action: "new" = 새 인스턴스, "instances" = 인스턴스 목록, "quit" = 런처 종료, "soon" = 준비 중 안내
const MENU = [
  { label: "NEW INSTANCE",  action: "new" },
  { label: "INSTANCE",      action: "instances" },
  { label: "COSMETICS",     action: "soon" },
  { label: "QUIT LAUNCHER", action: "quit" },
];
// 인스턴스 아이콘 색 (파스텔)
const PAL = [
  ["#ffc2d4", "#ffe0b5"], ["#b8f2e6", "#cbd5ff"], ["#d4c1ff", "#a8e6ff"], ["#ffe29a", "#ffb8b8"],
  ["#c4f0b5", "#9fe0d0"], ["#ffc8f0", "#c9b8ff"], ["#b5d8ff", "#d6f5ff"], ["#ffd0a8", "#ffb3c7"],
];
const LOADER_NAME = { vanilla: "Vanilla", fabric: "Fabric", forge: "Forge", neoforge: "NeoForge", quilt: "Quilt" };
// ================================================

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e[k] = v;
    else e.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && e.append(c));
  return e;
};

let state = { account: null, settings: {} };
let insts = [];
let sel = null;
let mcList = null; // [{id,type}]

// Python API 호출. pywebview 가 없으면 null.
const api = (name, ...a) => {
  const p = window.pywebview && window.pywebview.api;
  return p && p[name] ? p[name](...a) : Promise.resolve(null);
};
// {ok,data,error} 형태 → data 반환, 실패 시 토스트
async function call(name, ...a) {
  const r = await api(name, ...a);
  if (!r) return null;
  if (r.ok === false) { toast(r.error || "오류", 5000); return null; }
  return r.data !== undefined ? r.data : r;
}

function toast(t, ms = 2400) {
  const e = $("#toast"); e.textContent = t; e.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (e.hidden = true), ms);
}
const openModal = (id) => ($(id).hidden = false);
const closeModals = () => document.querySelectorAll(".modal").forEach((m) => (m.hidden = true));
const grad = (i) => `linear-gradient(135deg, ${PAL[i % PAL.length][0]}, ${PAL[i % PAL.length][1]})`;
const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
const loaderText = (i) => `${i.mc} · ${LOADER_NAME[i.loader] || i.loader}` + (i.loader !== "vanilla" && i.loader_version ? ` ${i.loader_version}` : "");

// ---------- 화면 전환 ----------
function showView(v) {
  document.body.dataset.view = v;
  if (window.__pano && window.__pano.setDim) window.__pano.setDim(v === "home" ? 0.84 : 1.0);
  $("#viewInstances").hidden = v !== "instances";
  $("#viewNew").hidden = v !== "new";
}

function buildMenu() {
  const nav = $("#menu"); nav.innerHTML = "";
  MENU.forEach((m) => nav.append(el("button", { text: m.label, onclick: () => runAction(m.action) })));
}
function runAction(a) {
  if (a === "quit") return api("quit");
  if (a === "soon") return toast("준비 중입니다");
  if (a === "new") return openNew();
  if (a === "instances") return openInstances();
}

// ---------- 계정 ----------
window.onLoginResult = (ok, err) => {
  if (ok) { closeModals(); toast("Microsoft 로그인 완료"); }
  else { $("#loginErr").textContent = /Invalid app registration|AppRegInfo/i.test(err || "") ? "이 앱 ID는 아직 Mojang 승인을 받지 못했습니다 (설정 창의 안내 참고)." : (err || "로그인 실패"); }
};
window.onWindowState = (big) => {
  document.body.classList.toggle("maxed", !!big);                    // 최대화/전체화면에서는 크기 조절 핸들 숨김
  $("#dragBar").classList.toggle("pywebview-drag-region", !big);     // 최대화/전체화면에서는 창 이동 잠금
  $("#icMax").innerHTML = big
    ? '<rect x="3" y="1" width="7.5" height="7.5" rx="1"/><path d="M1.5 3.5v6a1 1 0 0 0 1 1h6"/>'
    : '<rect x="1.5" y="1.5" width="9" height="9" rx="1"/>';
};
window.setAccount = function (acc) {
  state.account = acc;
  $("#accountName").textContent = acc ? acc.username : "로그인";
  const img = $("#avatar");
  img.onerror = () => img.removeAttribute("src");
  if (acc) img.src = `https://mc-heads.net/avatar/${encodeURIComponent(acc.username)}/64`;
  else img.removeAttribute("src");
  $("#logoutBtn").hidden = !acc;
};

// ---------- Python → JS 콜백 ----------
window.onProgress = function (text, pct) {
  $("#progress").hidden = false;
  if (text != null) $("#pText").textContent = text;
  if (pct != null) $("#pFill").style.width = Math.min(100, pct) + "%";
};
window.onGameStarted = () => { setTimeout(() => ($("#progress").hidden = true), 2500); if (window.__pano) window.__pano.pause(true); };
window.onGameExit = (code) => { if (window.__pano) window.__pano.pause(false); $("#progress").hidden = true; toast(`게임 종료 (코드 ${code})`); if (document.body.dataset.view === "instances") loadInstances(); };
window.onError = (msg) => { $("#progress").hidden = true; toast("오류: " + msg, 7000); };

// ============================================================
//  INSTANCE 목록
// ============================================================
async function openInstances() { showView("instances"); await loadInstances(); }

async function loadInstances() {
  insts = (await call("list_instances")) || [];
  if (!insts.find((i) => i.id === sel)) sel = insts[0] ? insts[0].id : null;
  renderInstances();
}

function renderInstances() {
  const grid = $("#instGrid"); grid.innerHTML = "";
  const q = $("#instSearch").value.trim().toLowerCase();
  const list = insts.filter((i) => !q || i.name.toLowerCase().includes(q));
  if (!list.length) {
    grid.append(el("div", { class: "empty" }, insts.length ? "검색 결과가 없습니다" : ["인스턴스가 없습니다", el("br"), "오른쪽 위 + NEW INSTANCE 로 만들어 보세요"]));
  }
  list.forEach((i) => {
    const card = el("div", { class: "icard" + (i.id === sel ? " sel" : ""), onclick: () => { sel = i.id; renderInstances(); }, ondblclick: () => launch(i.id) },
      el("div", { class: "iicon", style: `background:${grad(i.icon)}` }, (i.name[0] || "?").toUpperCase()),
      el("div", { class: "iname", text: i.name }),
      el("div", { class: "imeta", text: loaderText(i) }));
    grid.append(card);
  });
  renderSide();
}

function renderSide() {
  const side = $("#instSide"); side.innerHTML = "";
  const i = insts.find((x) => x.id === sel);
  if (!i) { side.append(el("div", { class: "hint", text: "인스턴스를 선택하세요" })); return; }
  const last = i.last_played ? new Date(i.last_played * 1000).toLocaleString() : "플레이 기록 없음";
  side.append(
    el("div", { class: "iicon lg", style: `background:${grad(i.icon)}` }, (i.name[0] || "?").toUpperCase()),
    el("div", { class: "sname", text: i.name }),
    el("div", { class: "smeta" }, `Minecraft ${i.mc}`, el("br"), LOADER_NAME[i.loader] + (i.loader_version ? ` ${i.loader_version}` : ""), el("br"), last),
    el("button", { class: "btn primary play", text: "▶  PLAY", onclick: () => launch(i.id) }),
    el("button", { class: "btn", text: "편집 / 모드", onclick: () => openEdit(i.id) }),
    el("button", { class: "btn", text: "폴더 열기", onclick: () => call("open_instance_dir", i.id) }),
    el("button", { class: "btn", text: "복제", onclick: async () => { const r = await call("duplicate_instance", i.id); if (r) { sel = r.id; await loadInstances(); toast("복제됨"); } } }),
    el("button", { class: "btn ghost danger", text: "삭제", onclick: () => askDelete(i) }),
  );
}

let delArm = null;
function askDelete(i) {
  // 두 번 눌러야 삭제 (실수 방지)
  if (delArm !== i.id) { delArm = i.id; toast(`"${i.name}" 삭제하려면 삭제를 한 번 더 누르세요`, 3000); setTimeout(() => (delArm = null), 3000); return; }
  delArm = null;
  call("delete_instance", i.id).then(async (r) => { if (r !== null) { toast("삭제됨"); await loadInstances(); } });
}

async function launch(id) {
  const r = await api("launch", id);
  if (r && r.ok === false) { toast(r.error, 4000); if (/로그인/.test(r.error)) openModal("#loginModal"); return; }
  $("#progress").hidden = false; $("#pFill").style.width = "0%"; $("#pText").textContent = "준비 중";
}

// ============================================================
//  NEW INSTANCE
// ============================================================
let nw;
const freshNew = () => ({ name: "", icon: 0, mc: "", loader: "fabric", lv: "", api: true, jars: [], types: { release: true, snapshot: false, old: false }, support: {}, lvList: [] });

async function openNew() {
  nw = freshNew();
  showView("new");
  $("#nwName").value = ""; $("#nwSearch").value = "";
  document.querySelectorAll("#nwTypes .chipf").forEach((b) => b.classList.toggle("on", !!nw.types[b.dataset.t]));
  renderIcons(); renderJars(); renderLoaderSeg();
  $("#nwVersions").innerHTML = ""; $("#nwVersions").append(el("div", { class: "empty", text: "버전 목록을 불러오는 중..." }));
  if (!mcList) mcList = (await call("mc_versions")) || [];
  if (!mcList.length) { $("#nwVersions").innerHTML = ""; $("#nwVersions").append(el("div", { class: "empty", text: "버전 목록을 불러오지 못했습니다. 인터넷 연결을 확인하세요." })); return; }
  const first = mcList.find((v) => v.type === "release");
  nw.mc = first ? first.id : mcList[0].id;
  renderVersions(); refreshLoaders();
}

function renderIcons() {
  const box = $("#nwIcons"); box.innerHTML = "";
  PAL.forEach((_, i) => box.append(el("div", { class: "sw" + (nw.icon === i ? " on" : ""), style: `background:${grad(i)}`, onclick: () => { nw.icon = i; renderIcons(); } })));
}

function typeOf(t) { return t === "release" ? "release" : t === "snapshot" ? "snapshot" : "old"; }
function renderVersions() {
  const box = $("#nwVersions"); box.innerHTML = "";
  const q = $("#nwSearch").value.trim().toLowerCase();
  const list = mcList.filter((v) => nw.types[typeOf(v.type)] && (!q || v.id.toLowerCase().includes(q)));
  if (!list.length) box.append(el("div", { class: "empty", text: "해당하는 버전이 없습니다" }));
  list.slice(0, 400).forEach((v) =>
    box.append(el("div", { class: "vrow" + (v.id === nw.mc ? " on" : ""), onclick: () => { nw.mc = v.id; renderVersions(); refreshLoaders(); } },
      v.id, el("span", { class: "tag", text: v.type }))));
  updateSummary();
}

function renderLoaderSeg() {
  const seg = $("#nwLoader"); seg.innerHTML = "";
  ["vanilla", "fabric", "forge", "neoforge", "quilt"].forEach((l) => {
    const ok = l === "vanilla" || nw.support[l] !== false;
    const b = el("button", { text: LOADER_NAME[l], class: nw.loader === l ? "on" : "", onclick: () => { nw.loader = l; nw.lv = ""; renderLoaderSeg(); loadLoaderVersions(); } });
    b.disabled = !ok; seg.append(b);
  });
  $("#nwBuiltin").textContent = nw.loader === "vanilla"
    ? "Vanilla는 모드를 쓸 수 없어서 JVM 최적화만 적용됩니다. FPS 모드까지 쓰려면 Fabric을 고르세요."
    : "⚡ FPS 최적화 모드(Sodium · Lithium · FerriteCore · 엔티티 컬링 등)가 런처에 내장되어 자동으로 적용됩니다.";
  $("#nwRendererWrap").hidden = nw.loader !== "fabric";
  $("#nwLoaderVer").style.display = nw.loader === "vanilla" ? "none" : "";
  updateSummary();
}

async function refreshLoaders() {
  nw.support = {}; renderLoaderSeg();
  const mc = nw.mc;
  const s = await call("loader_support", mc);
  if (mc !== nw.mc) return; // 그 사이 다른 버전을 골랐으면 무시
  nw.support = s || {};
  if (nw.loader !== "vanilla" && nw.support[nw.loader] === false) { nw.loader = "vanilla"; nw.lv = ""; }
  renderLoaderSeg(); loadLoaderVersions();
}

async function loadLoaderVersions() {
  const sl = $("#nwLoaderVer"); sl.innerHTML = "";
  if (nw.loader === "vanilla") return;
  sl.append(el("option", { value: "", text: "불러오는 중..." }));
  const loader = nw.loader, mc = nw.mc;
  const list = await call("loader_versions", loader, mc);
  if (loader !== nw.loader || mc !== nw.mc) return;
  sl.innerHTML = "";
  sl.append(el("option", { value: "", text: "최신 버전 (자동)" }));
  (list || []).forEach((v) => sl.append(el("option", { value: v, text: v })));
  sl.value = nw.lv || "";
}

function renderJars() {
  const box = $("#nwJars"); box.innerHTML = "";
  nw.jars.forEach((p, idx) => box.append(el("div", { class: "jar" }, el("span", { text: p.split(/[\\/]/).pop() }), el("button", { text: "✕", onclick: () => { nw.jars.splice(idx, 1); renderJars(); } }))));
  $("#nwJarCount").textContent = nw.jars.length ? `${nw.jars.length}개 추가됨` : "";
}

function updateSummary() {
  if (!nw) return;
  $("#nwSummary").textContent = `${nw.mc || "-"} · ${LOADER_NAME[nw.loader]}` + (nw.lv ? ` ${nw.lv}` : "");
}

async function createInstance() {
  const name = $("#nwName").value.trim() || "New Instance";
  if (!nw.mc) return toast("마인크래프트 버전을 선택하세요");
  const r = await call("create_instance", { name, mc: nw.mc, loader: nw.loader, loader_version: $("#nwLoaderVer").value || null, renderer: nw.loader === "fabric" ? $("#nwRenderer").value : "opengl", icon: nw.icon, jars: nw.jars });
  if (!r) return;
  sel = r.id; toast("인스턴스를 만들었습니다 (첫 실행 때 게임 파일을 설치합니다)", 3500);
  await openInstances();
}

// ============================================================
//  인스턴스 편집 (모드 / 설정)
// ============================================================
let ed = null; // 편집 중인 인스턴스

function setTab(t) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $("#tabMods").hidden = t !== "mods"; $("#tabSet").hidden = t !== "set";
}

async function openEdit(id) {
  ed = insts.find((i) => i.id === id); if (!ed) return;
  $("#editTitle").textContent = ed.name; $("#edErr").textContent = "";
  $("#mrBox").hidden = true; $("#editModal").classList.remove("searching");
  setTab("mods"); openModal("#editModal");
  await renderMods(); await fillSettings();
}

async function renderMods() {
  const box = $("#edModList"); box.innerHTML = "";
  if (ed.loader === "vanilla") box.append(el("div", { class: "empty", text: "Vanilla 인스턴스에는 모드를 넣을 수 없습니다. 설정 탭에서 로더를 바꾸세요." }));
  const mods = (await call("list_mods", ed.id)) || [];
  mods.forEach((m) => box.append(el("div", { class: "mod" + (m.enabled ? "" : " off") },
    el("span", { class: "nm", text: m.file.replace(/\.disabled$/, "") }), el("span", { class: "sz", text: fmtSize(m.size) }),
    ...(m.builtin ? [el("span", { class: "bi", text: "⚡ 내장" })] : [
    el("button", { text: m.enabled ? "끄기" : "켜기", onclick: async () => { await call("toggle_mod", ed.id, m.file); renderMods(); } }),
    el("button", { class: "del", text: "삭제", onclick: async () => { await call("remove_mod", ed.id, m.file); renderMods(); } })]))));
  if (!mods.length && ed.loader !== "vanilla") box.append(el("div", { class: "empty", text: "설치된 모드가 없습니다" }));
  $("#edModCount").textContent = mods.length ? `${mods.length}개` : "";
}

async function fillSettings() {
  $("#edName").value = ed.name; $("#edRam").value = ed.ram_gb || ""; $("#edJvm").value = ed.jvm_args || ""; $("#edWarn").textContent = "";
  $("#edOptJvm").checked = ed.opt_jvm !== false; $("#edRenderer").value = ed.renderer || "opengl"; $("#edRendererWrap").hidden = ed.loader !== "fabric";
  if (!mcList) mcList = (await call("mc_versions")) || [];
  await fillEdMc();
  const ld = $("#edLoader"); ld.innerHTML = "";
  ["vanilla", "fabric", "forge", "neoforge", "quilt"].forEach((l) => ld.append(el("option", { value: l, text: LOADER_NAME[l] })));
  ld.value = ed.loader;
  await fillEdLoaderVer();
}
async function fillEdMc() {
  const sn = $("#edSnap").checked, sl = $("#edMc"); sl.innerHTML = "";
  (mcList || []).filter((v) => v.type === "release" || v.id === ed.mc || (sn && v.type === "snapshot")).forEach((v) => sl.append(el("option", { value: v.id, text: v.id })));
  sl.value = ed.mc;
}
async function fillEdLoaderVer() {
  const sl = $("#edLoaderVer"); sl.innerHTML = ""; const loader = $("#edLoader").value, mc = $("#edMc").value;
  sl.disabled = loader === "vanilla";
  if (loader === "vanilla") { sl.append(el("option", { value: "", text: "-" })); return; }
  sl.append(el("option", { value: "", text: "최신 버전 (자동)" }));
  const list = (await call("loader_versions", loader, mc)) || [];
  list.forEach((v) => sl.append(el("option", { value: v, text: v })));
  sl.value = loader === ed.loader && mc === ed.mc ? ed.loader_version || "" : "";
}

async function saveEdit() {
  const patch = { name: $("#edName").value.trim() || ed.name, ram_gb: +$("#edRam").value || null, jvm_args: $("#edJvm").value.trim(), opt_jvm: $("#edOptJvm").checked, renderer: $("#edLoader").value === "fabric" ? $("#edRenderer").value : "opengl", mc: $("#edMc").value, loader: $("#edLoader").value, loader_version: $("#edLoaderVer").value || null };
  const r = await call("update_instance", ed.id, patch);
  if (!r) return;
  closeModals(); toast("저장됨"); await loadInstances();
}

async function searchModrinth() {
  const list = $("#mrList"); list.innerHTML = ""; list.append(el("div", { class: "empty", text: "검색 중..." }));
  const res = await call("modrinth_search", $("#mrQuery").value.trim(), ed.mc, ed.loader);
  list.innerHTML = "";
  if (!res || !res.length) { list.append(el("div", { class: "empty", text: "검색 결과가 없습니다" })); return; }
  res.forEach((m) => {
    const btn = el("button", { class: "btn primary", text: "설치" });
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = "설치 중...";
      const r = await call("modrinth_install", ed.id, m.id);
      btn.textContent = r ? "설치됨 ✓" : "실패";
      if (r) { toast(`설치: ${r.join(", ") || "이미 설치됨"}`, 4000); renderMods(); } else btn.disabled = false;
    };
    list.append(el("div", { class: "mr" },
      m.icon ? el("img", { src: m.icon, alt: "" }) : el("div", { class: "ph" }),
      el("div", { class: "info" }, el("div", { class: "t", text: m.title }), el("div", { class: "d", text: `${m.author} · ↓${m.downloads.toLocaleString()} · ${m.desc}` })),
      btn));
  });
}

// ============================================================
//  이벤트 연결
// ============================================================
function wire() {
  document.querySelectorAll("[data-soon]").forEach((b) => (b.onclick = () => toast("준비 중입니다")));
  document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = closeModals));
  document.querySelectorAll("[data-home]").forEach((b) => (b.onclick = () => showView("home")));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (document.querySelector(".modal:not([hidden])")) closeModals(); else showView("home");
  });
  let rzStyle = null;
  const rzEnd = () => { if (rzStyle) { rzStyle.remove(); rzStyle = null; } };
  document.querySelectorAll(".rz").forEach((h) => h.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    rzEnd(); rzStyle = document.createElement("style");
    rzStyle.textContent = `*{cursor:${getComputedStyle(h).cursor}!important}`; document.head.append(rzStyle);
    api("begin_resize", h.dataset.e);
  }));
  window.addEventListener("mouseup", rzEnd); window.addEventListener("blur", rzEnd);
  $("#wMin").onclick = () => api("minimize");
  $("#wMax").onclick = () => api("toggle_maximize");
  $("#wClose").onclick = () => api("quit");
  $("#dragBar").ondblclick = () => api("toggle_maximize");
  document.addEventListener("keydown", (e) => { if (e.key === "F11") { e.preventDefault(); api("toggle_fullscreen"); } });

  // 계정 / 설정
  $("#accountBtn").onclick = () => { $("#loginErr").textContent = ""; $("#offName").value = state.settings.offline_name || ""; openModal("#loginModal"); };
  $("#settingsBtn").onclick = () => { const s = state.settings; $("#ram").value = s.ram_gb || 4; $("#minLaunch").checked = s.minimize_on_launch !== false; $("#ramHint").textContent = `이 PC 메모리 약 ${s.total_ram || "?"}GB · 권장 ${Math.min(Math.max(s.total_ram >= 16 ? 6 : s.total_ram >= 8 ? 4 : 3, 2), 8)}GB (너무 크게 주면 오히려 끊김이 생깁니다)`; $("#clientId").value = s.client_id || ""; $("#cidBox").hidden = !!s.client_id_bundled; openModal("#settingsModal"); };
  $("#saveSettings").onclick = async () => { state.settings = { ...state.settings, ram_gb: +$("#ram").value || 4, minimize_on_launch: $("#minLaunch").checked, client_id: $("#clientId").value.trim() }; await api("save_settings", state.settings); closeModals(); toast("저장됨"); };
  $("#msBtn").onclick = async () => {
    $("#loginErr").textContent = "";
    const r = await api("ms_login");
    if (!r || !r.ok) { $("#loginErr").textContent = (r && r.error) || "오류"; return; }
    $("#loginErr").textContent = "로그인 창에서 Microsoft 계정으로 로그인하세요...";
  };
  $("#offBtn").onclick = async () => {
    const r = await api("offline_login", $("#offName").value);
    if (!r || !r.ok) { $("#loginErr").textContent = (r && r.error) || "오류"; return; }
    state.settings.offline_name = $("#offName").value.trim(); closeModals();
  };
  $("#logoutBtn").onclick = async () => { await api("logout"); closeModals(); };

  // 인스턴스 목록
  $("#instSearch").oninput = renderInstances;
  $("#goNew").onclick = openNew;

  // 새 인스턴스
  $("#nwTypes").addEventListener("click", (e) => {
    const b = e.target.closest(".chipf"); if (!b) return;
    nw.types[b.dataset.t] = !nw.types[b.dataset.t]; b.classList.toggle("on", nw.types[b.dataset.t]); renderVersions();
  });
  $("#nwSearch").oninput = renderVersions;
  $("#nwLoaderVer").onchange = (e) => { nw.lv = e.target.value; updateSummary(); };
  $("#nwAddJars").onclick = async () => { const ps = (await api("pick_jars")) || []; ps.forEach((p) => !nw.jars.includes(p) && nw.jars.push(p)); renderJars(); };
  $("#nwCreate").onclick = createInstance;

  // 편집
  document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  $("#edAddJars").onclick = async () => { const ps = (await api("pick_jars")) || []; if (ps.length) { await call("add_mods", ed.id, ps); renderMods(); } };
  $("#edModrinth").onclick = () => { if (ed.loader === "vanilla") return toast("Vanilla에는 모드를 설치할 수 없습니다"); $("#mrBox").hidden = !$("#mrBox").hidden; $("#editModal").classList.toggle("searching", !$("#mrBox").hidden); if (!$("#mrBox").hidden) searchModrinth(); };
  $("#mrGo").onclick = searchModrinth;
  $("#mrQuery").onkeydown = (e) => e.key === "Enter" && searchModrinth();
  $("#edSnap").onchange = async () => { await fillEdMc(); await fillEdLoaderVer(); };
  $("#edMc").onchange = fillEdLoaderVer;
  $("#edLoader").onchange = () => { $("#edWarn").textContent = "로더/버전을 바꾸면 다음 실행 때 다시 설치됩니다. 기존 모드는 새 버전과 호환되지 않을 수 있습니다."; fillEdLoaderVer(); };
  $("#edSave").onclick = saveEdit;
}

async function init() {
  if (init.done) return; init.done = true;
  buildMenu(); wire();
  const st = await api("get_state");
  if (st) state = st;
  $("#version").textContent = "Pastel Launcher 1.0";
  window.setAccount(state.account);
  // 처음 설치 후 첫 실행에서만, 로그인이 안 되어 있으면 로그인 창을 자동으로 보여 줌
  try {
    if (!state.account && !localStorage.getItem("pastel_login_prompted")) {
      localStorage.setItem("pastel_login_prompted", "1");
      setTimeout(() => { $("#loginErr").textContent = ""; $("#offName").value = state.settings.offline_name || ""; openModal("#loginModal"); }, 700);
    }
  } catch (e) {}
}
window.addEventListener("pywebviewready", init);
setTimeout(() => { if (!window.pywebview) init(); }, 400);
