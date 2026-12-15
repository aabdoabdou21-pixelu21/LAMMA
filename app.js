const $ = (s) => document.querySelector(s);
const toast = (message) => { const el=$("#toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),3000); };
let sessionToken = localStorage.getItem("lamma_session") || "";
let currentUser = null;
let installPrompt = null;

const API_BASE = (window.LAMMA_API_BASE || "").replace(/\/$/, "");
async function api(url, options={}) {
  url = API_BASE + url;
  const headers = { "Content-Type":"application/json", ...(options.headers||{}) };
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  const response = await fetch(url, {...options, headers});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.error || "حدث خطأ. حاول مجدداً.");
  return data;
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function loadTournaments() {
  try {
    const rows = await api("/api/tournaments");
    $("#statTournaments").textContent = String(rows.length).padStart(2,"0");
    $("#tournamentGrid").innerHTML = rows.map(t => {
      const pct = Math.min(100, Math.round(t.players / t.max_players * 100));
      const open = t.status === "registration" && t.players < t.max_players;
      return `<article class="tournament-card">
        <div class="card-top"><span class="game-chip">${escapeHtml(t.game)}</span><span class="status ${open?"":"soon"}">${open?"التسجيل مفتوح":"قريباً / مكتمل"}</span></div>
        <h3>${escapeHtml(t.title)}</h3><div class="mode">${escapeHtml(t.mode)}</div>
        <div class="prize">✦ الجائزة: ${escapeHtml(t.prize)}</div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="card-foot"><span>${t.players} / ${t.max_players} لاعب</span><span>${pct}%</span></div>
        <button class="btn ${open?"primary":"ghost"} join-btn" data-join="${t.id}" ${open?"":"disabled"}>${open?"سجّل في البطولة":"غير متاحة حالياً"}</button>
      </article>`;
    }).join("") || '<div class="loading">لا توجد بطولات حالياً.</div>';
    document.querySelectorAll("[data-join]").forEach(btn => btn.addEventListener("click", async () => {
      if (!sessionToken) return openAuth();
      btn.disabled = true;
      try { const result = await api(`/api/tournaments/${btn.dataset.join}/join`, {method:"POST",body:"{}"}); toast(result.message); await loadTournaments(); }
      catch(e) { toast(e.message); btn.disabled=false; }
    }));
  } catch(e) {
    const demo = [
      {id:1,title:"ليلة التحدي",game:"Free Fire",mode:"Squad • 4 لاعبين",prize:"نقاط LAMMA",status:"registration",players:18,max_players:48},
      {id:2,title:"ملوك الساحة",game:"PUBG Mobile",mode:"Squad • 4 لاعبين",prize:"نقاط LAMMA",status:"registration",players:32,max_players:64},
      {id:3,title:"ديربي الأبطال",game:"eFootball",mode:"1 ضد 1",prize:"نقاط LAMMA",status:"soon",players:0,max_players:32}
    ];
    $("#statTournaments").textContent = "03";
    $("#tournamentGrid").innerHTML = demo.map(t => {
      const pct = Math.min(100, Math.round(t.players / t.max_players * 100));
      const open = t.status === "registration";
      return `<article class="tournament-card">
        <div class="card-top"><span class="game-chip">${escapeHtml(t.game)}</span><span class="status ${open?"":"soon"}">${open?"عرض تجريبي":"قريباً"}</span></div>
        <h3>${escapeHtml(t.title)}</h3><div class="mode">${escapeHtml(t.mode)}</div>
        <div class="prize">✦ الجائزة: ${escapeHtml(t.prize)}</div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="card-foot"><span>${t.players} / ${t.max_players} لاعب</span><span>${pct}%</span></div>
        <button class="btn ghost join-btn" disabled>اربط الخادم للتسجيل</button>
      </article>`;
    }).join("");
    toast("وضع العرض: اربط خادم LAMMA لتفعيل الحسابات والتسجيل.");
  }
}
function showUser(user) {
  currentUser=user;
  $("#loginBtn").classList.toggle("hidden",!!user);
  $("#avatar").classList.toggle("hidden",!user);
  if(user?.picture) $("#avatar").src=user.picture;
  $("#authModal").classList.add("hidden");
  if(user) {
    toast(`مرحباً ${user.username || user.name} 👋`);
    api("/api/admin/overview").then(()=>$("#adminLink")?.classList.remove("hidden")).catch(()=>$("#adminLink")?.classList.add("hidden"));
  } else {
    $("#adminLink")?.classList.add("hidden");
  }
}
let authMode = "register";
function openAuth(mode="register") {
  authMode=mode;
  $("#authModal").classList.remove("hidden");
  $("#authError").textContent="";
  $("#authTitle").textContent=mode === "register" ? "إنشاء حساب جديد" : "تسجيل الدخول";
  $("#authDescription").textContent=mode === "register" ? "أنشئ حسابك للانضمام إلى مجتمع LAMMA." : "أدخل بيانات حسابك للمتابعة.";
  $("#nameField").classList.toggle("hidden",mode === "login");
  $("#nameInput").required=mode === "register";
  $("#passwordInput").autocomplete=mode === "register" ? "new-password" : "current-password";
  $("#authSubmit").textContent=mode === "register" ? "إنشاء الحساب" : "دخول";
  $("#authSwitch").textContent=mode === "register" ? "لديك حساب؟ تسجيل الدخول" : "ليس لديك حساب؟ إنشاء حساب";
  $("#nameInput").focus();
}
$("#authSwitch").addEventListener("click",()=>openAuth(authMode === "register" ? "login" : "register"));
$("#authClose").addEventListener("click",()=>$("#authModal").classList.add("hidden"));
$("#authForm").addEventListener("submit", async (event)=>{
  event.preventDefault();
  const button=$("#authSubmit"); button.disabled=true; $("#authError").textContent="";
  const payload={email:$("#emailInput").value,password:$("#passwordInput").value};
  if(authMode === "register") payload.name=$("#nameInput").value;
  try {
    const result=await api(authMode === "register" ? "/api/auth/register" : "/api/auth/login",{method:"POST",body:JSON.stringify(payload)});
    sessionToken=result.token; localStorage.setItem("lamma_session",sessionToken); showUser(result.user);
    $("#authForm").reset();
  } catch(e) { $("#authError").textContent=e.message; }
  finally { button.disabled=false; }
});
async function restoreSession() {
  if(!sessionToken) return;
  try { showUser(await api("/api/me")); } catch { localStorage.removeItem("lamma_session"); sessionToken=""; }
}
$("#loginBtn").addEventListener("click",()=>openAuth("register"));
$("#ctaLogin").addEventListener("click",()=>openAuth("register"));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("#installBtn").classList.remove("hidden");});
$("#installBtn").addEventListener("click",async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("#installBtn").classList.add("hidden");});
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js", {scope: "./"}).catch(()=>{}));
loadTournaments(); restoreSession();

