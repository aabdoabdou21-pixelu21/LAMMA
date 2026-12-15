const $ = s => document.querySelector(s);
const token = localStorage.getItem("lamma_session") || "";
const headers = {"Content-Type":"application/json", ...(token ? {Authorization:`Bearer ${token}`} : {})};
const notice = (message, error=false) => { const el=$("#adminNotice"); el.textContent=message; el.classList.toggle("error",error); };
const toast = message => { const el=$("#adminToast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); };
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(url, options={}) { const r=await fetch(url,{...options,headers:{...headers,...(options.headers||{})}}); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.error||"تعذر تنفيذ الطلب."); return d; }
const date = v => v ? new Date(v.includes("T")?v:v.replace(" ","T")+"Z").toLocaleString("ar-DZ") : "—";
async function load(){
  if(!token){notice("سجّل الدخول بحساب المشرف أولاً من الصفحة الرئيسية، ثم افتح لوحة الإدارة.",true);return;}
  try{
    const [overview,users,tournaments]=await Promise.all([api("/api/admin/overview"),api("/api/admin/users"),api("/api/admin/tournaments")]);
    $("#countUsers").textContent=overview.users; $("#countTournaments").textContent=overview.tournaments; $("#countRegistrations").textContent=overview.registrations;
    $("#usersLabel").textContent=`${users.length} حساب`;
    $("#userRows").innerHTML=users.length?users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(date(u.created_at))}</td></tr>`).join(""):'<tr><td colspan="3" class="empty-row">لا توجد حسابات بعد.</td></tr>';
    $("#tournamentRows").innerHTML=tournaments.length?tournaments.map(t=>`<tr><td>${esc(t.title)}</td><td>${esc(t.game)}</td><td>${t.registered_count} / ${t.max_players}</td><td>${esc(statusName(t.status))}</td><td><button class="table-action" data-players="${t.id}" data-title="${esc(t.title)}">المشاركون</button><button class="table-action secondary" data-status="${t.id}" data-next="${t.status==='registration'?'soon':'registration'}">${t.status==='registration'?'إيقاف التسجيل':'فتح التسجيل'}</button></td></tr>`).join(""):'<tr><td colspan="5" class="empty-row">لا توجد بطولات.</td></tr>';
    document.querySelectorAll("[data-players]").forEach(b=>b.addEventListener("click",()=>showPlayers(b.dataset.players,b.dataset.title)));
    document.querySelectorAll("[data-status]").forEach(b=>b.addEventListener("click",async()=>{try{await api(`/api/admin/tournaments/${b.dataset.status}/status`,{method:"PATCH",body:JSON.stringify({status:b.dataset.next})});toast("تم تحديث حالة البطولة.");await load();}catch(e){toast(e.message);}}));
    $("#adminContent").classList.remove("hidden"); notice("تم التحقق من صلاحيات المشرف بنجاح.");
  }catch(e){notice(e.message.includes("المشرف")?e.message:`${e.message} تأكد من أن ADMIN_EMAIL في ملف .env يطابق بريد حسابك.`,true);$("#adminContent").classList.add("hidden");}
}
async function showPlayers(id,title){try{const rows=await api(`/api/admin/tournaments/${id}/players`);$("#playersTitle").textContent=`المشاركون — ${title}`;$("#playersRows").innerHTML=rows.length?rows.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.email)}</td><td>${esc(date(p.joined_at))}</td></tr>`).join(""):'<tr><td colspan="3" class="empty-row">لا يوجد مشاركون مسجلون بعد.</td></tr>';$("#playersPanel").classList.remove("hidden");$("#playersPanel").scrollIntoView({behavior:"smooth"});}catch(e){toast(e.message);}}
$("#createTournament").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const payload=Object.fromEntries(f.entries());payload.max_players=Number(payload.max_players);try{await api("/api/admin/tournaments",{method:"POST",body:JSON.stringify(payload)});e.currentTarget.reset();toast("تم إنشاء البطولة بنجاح.");await load();}catch(err){toast(err.message);}});
$("#adminRefresh").addEventListener("click",load); $("#closePlayers").addEventListener("click",()=>$("#playersPanel").classList.add("hidden")); load();
