import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut, getIdTokenResult } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, getDocs, getDoc, doc, updateDoc, addDoc, deleteDoc, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";
const config={apiKey:"AIzaSyCJVUqfDrqfAImY5gXzQwpXKGZ6ZeK2lhg",authDomain:"lamma-34e2b.firebaseapp.com",projectId:"lamma-34e2b",storageBucket:"lamma-34e2b.firebasestorage.app",messagingSenderId:"569361153261",appId:"1:569361153261:web:e30729ac77623364ece0e4",measurementId:"G-K1LXB6MEQ7"};
const app=initializeApp(config),auth=getAuth(app),db=getFirestore(app),functions=getFunctions(app),provider=new GoogleAuthProvider();
const $=id=>document.getElementById(id),loginBox=$("adminLogin"),adminApp=$("adminApp"),message=$("adminMessage");
let currentUser=null;
const say=t=>{if(message)message.textContent=t};
const safe=(v)=>String(v??"");
$("adminGoogle").addEventListener("click",async()=>{try{await signInWithPopup(auth,provider)}catch(e){say("تعذر تسجيل الدخول: "+e.message)}});
$("verifyAdmin").addEventListener("click",async()=>{
  if(!auth.currentUser){say("سجّل الدخول بحساب Google أولاً.");return}
  const code=$("adminCode").value.trim();if(!code){say("أدخل رمز صلاحية الإدارة.");return}
  $("verifyAdmin").disabled=true;say("جارٍ التحقق الآمن من الرمز...");
  try{
    const bootstrap=httpsCallable(functions,"activateAdmin");
    await bootstrap({code});
    await auth.currentUser.getIdToken(true);
    $("adminCode").value="";
    await checkAdmin();
  }catch(e){say(e.code==="functions/permission-denied"?"رمز الإدارة غير صحيح.":`فشل التحقق: ${e.message}`)}
  finally{$("verifyAdmin").disabled=false}
});
$("adminLogout").addEventListener("click",()=>signOut(auth));
onAuthStateChanged(auth,async user=>{currentUser=user;if(!user){loginBox.hidden=false;adminApp.hidden=true;$("adminState").textContent="غير مسجل";return}await checkAdmin()});
async function checkAdmin(){
  if(!auth.currentUser)return;
  try{
    const token=await getIdTokenResult(auth.currentUser,true);
    if(token.claims.admin===true){loginBox.hidden=true;adminApp.hidden=false;$("adminState").textContent="مشرف موثّق";await loadAll()}
    else{loginBox.hidden=false;adminApp.hidden=true;$("adminState").textContent="يتطلب صلاحية";say(`تم تسجيل الدخول باسم ${auth.currentUser.email||""}. أدخل رمز الإدارة لتفعيل الصلاحية.`)}
  }catch(e){say("تعذر التحقق من صلاحيات الحساب: "+e.message)}
}
async function loadAll(){
  const [users,tournaments,matches,prizes]=await Promise.all([
    getDocs(query(collection(db,"users"),orderBy("createdAt","desc"),limit(100))),
    getDocs(query(collection(db,"tournaments"),orderBy("createdAt","desc"),limit(50))),
    getDocs(query(collection(db,"matches"),orderBy("createdAt","desc"),limit(50))),
    getDocs(query(collection(db,"prizes"),orderBy("createdAt","desc"),limit(50)))
  ]);
  $("totalPlayers").textContent=users.size;$("totalTournaments").textContent=tournaments.size;$("totalMatches").textContent=matches.size;
  const ul=$("playersList");ul.replaceChildren();
  users.forEach(s=>{const u=s.data(),row=document.createElement("div");row.className="admin-data-row";
    const info=document.createElement("span");info.textContent=`${u.displayName||"لاعب"} · ${u.email||""}`;
    const uid=document.createElement("code");uid.textContent=s.id;
    const points=document.createElement("input");points.type="number";points.min="0";points.value=Number(u.points||0);points.className="admin-points";
    const save=document.createElement("button");save.className="mini-action";save.textContent="حفظ النقاط";save.onclick=async()=>{await updateDoc(doc(db,"users",s.id),{points:Math.max(0,Number(points.value)||0),updatedAt:serverTimestamp()});save.textContent="تم الحفظ"};
    row.append(info,uid,points,save);ul.append(row)
  });
  renderCollection(tournaments,"tournamentList","title","tournaments");
  renderCollection(matches,"matchList","title","matches");
  renderCollection(prizes,"prizeList","title","prizes");
}
function renderCollection(snapshot,target,titleField,collectionName){
 const el=$(target);el.replaceChildren();
 if(snapshot.empty){el.textContent="لا توجد عناصر بعد.";return}
 snapshot.forEach(s=>{const row=document.createElement("div");row.className="admin-data-row";const name=document.createElement("span");name.textContent=safe(s.data()[titleField])||s.id;const del=document.createElement("button");del.className="mini-action";del.textContent="حذف";del.onclick=async()=>{if(confirm("هل تريد حذف هذا العنصر؟")){await deleteDoc(doc(db,collectionName,s.id));await loadAll()}};row.append(name,del);el.append(row)})
}
$("addTournament").addEventListener("click",async()=>{const title=$("tournamentTitle").value.trim();if(!title)return alert("أدخل اسم البطولة");await addDoc(collection(db,"tournaments"),{title,game:$("tournamentGame").value.trim(),date:$("tournamentDate").value,status:"مفتوحة",createdAt:serverTimestamp()});$("tournamentTitle").value="";$("tournamentGame").value="";$("tournamentDate").value="";await loadAll()});
$("addMatch").addEventListener("click",async()=>{const uid=$("matchUid").value.trim(),title=$("matchTitle").value.trim();if(!uid||!title)return alert("أدخل UID اللاعب واسم المباراة");const pts=Math.max(0,Number($("matchPoints").value)||0);await addDoc(collection(db,"matches"),{uid,title,result:$("matchResult").value.trim(),points:pts,status:"مسجلة",createdAt:serverTimestamp()});if(pts){const userRef=doc(db,"users",uid),userSnap=await getDoc(userRef);if(userSnap.exists())await updateDoc(userRef,{points:Number(userSnap.data().points||0)+pts,updatedAt:serverTimestamp()})}$("matchUid").value="";$("matchTitle").value="";$("matchResult").value="";$("matchPoints").value="";await loadAll()});
$("addPrize").addEventListener("click",async()=>{const title=$("prizeTitle").value.trim();if(!title)return alert("أدخل اسم الجائزة");await addDoc(collection(db,"prizes"),{title,description:$("prizeDescription").value.trim(),active:true,createdAt:serverTimestamp()});$("prizeTitle").value="";$("prizeDescription").value="";await loadAll()});
