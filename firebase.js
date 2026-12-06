import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged,
  signOut, setPersistence, browserLocalPersistence, getIdTokenResult
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, query,
  orderBy, limit, where, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

// إعدادات مشروع Firebase الحالي
const firebaseConfig = {
  apiKey: "AIzaSyCJVUqfDrqfAImY5gXzQwpXKGZ6ZeK2lhg",
  authDomain: "lamma-34e2b.firebaseapp.com",
  projectId: "lamma-34e2b",
  storageBucket: "lamma-34e2b.firebasestorage.app",
  messagingSenderId: "569361153261",
  appId: "1:569361153261:web:e30729ac77623364ece0e4",
  measurementId: "G-K1LXB6MEQ7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const $ = (id) => document.getElementById(id);
const loginButton = $("googleLogin");
const logoutButton = $("logout");
const statusBox = $("googleStatus");
const userInfo = $("userInfo");
const dashboard = $("playerDashboard");

function setStatus(message) { if (statusBox) statusBox.textContent = message; }
function errorText(error) {
  const messages = {
    "auth/unauthorized-domain": "هذا النطاق غير مسموح في Firebase. أضفه إلى Authentication → Settings → Authorized domains.",
    "auth/popup-blocked": "المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.",
    "auth/popup-closed-by-user": "أُغلقت نافذة تسجيل الدخول قبل إكمالها.",
    "auth/operation-not-allowed": "فعّل Google من Firebase Authentication → Sign-in method.",
    "permission-denied": "لا توجد صلاحية لقراءة هذه البيانات. راجع إعدادات Firestore Rules.",
    "unavailable": "الخدمة غير متاحة حالياً. تحقق من الإنترنت وحاول مجدداً."
  };
  return messages[error.code] || `حدث خطأ: ${error.message || error.code || "غير معروف"}`;
}

async function ensurePlayer(user) {
  const ref = doc(db, "users", user.uid);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      displayName: user.displayName || "لاعب LAMMA",
      email: user.email || "",
      photoURL: user.photoURL || "",
      points: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } else {
    await updateDoc(ref, {
      displayName: user.displayName || snapshot.data().displayName || "لاعب LAMMA",
      email: user.email || "",
      photoURL: user.photoURL || "",
      updatedAt: serverTimestamp()
    });
  }
}

function rankName(points) {
  if (points >= 5000) return "أسطورة";
  if (points >= 2500) return "محترف";
  if (points >= 1000) return "خبير";
  if (points >= 300) return "متقدم";
  return "مبتدئ";
}

async function loadPlayerDashboard(user) {
  if (!dashboard) return;
  dashboard.hidden = false;
  const profile = await getDoc(doc(db, "users", user.uid));
  const data = profile.data() || {};
  const points = Number(data.points || 0);
  $("playerPoints").textContent = points.toLocaleString("ar");
  $("playerRank").textContent = rankName(points);

  const matchesQuery = query(collection(db, "matches"), where("uid", "==", user.uid), orderBy("createdAt", "desc"), limit(20));
  const matchDocs = await getDocs(matchesQuery);
  $("playerMatches").textContent = String(matchDocs.size);
  const matchList = $("playerMatchesList");
  matchList.replaceChildren();
  if (matchDocs.empty) matchList.innerHTML = '<p class="muted">لا توجد مباريات مسجلة حالياً.</p>';
  matchDocs.forEach(item => {
    const m = item.data();
    const row = document.createElement("div");
    row.className = "dashboard-item";
    const title = document.createElement("strong");
    title.textContent = m.title || m.game || "مباراة";
    const detail = document.createElement("span");
    detail.textContent = `${m.result || "بانتظار النتيجة"} · ${m.status || "مسجلة"}`;
    row.append(title, detail);
    matchList.append(row);
  });

  const prizesQuery = query(collection(db, "prizes"), where("active", "==", true), orderBy("createdAt", "desc"), limit(20));
  const prizeDocs = await getDocs(prizesQuery);
  const prizeList = $("playerPrizes");
  prizeList.replaceChildren();
  if (prizeDocs.empty) prizeList.innerHTML = '<p class="muted">لا توجد جوائز منشورة حالياً.</p>';
  prizeDocs.forEach(item => {
    const p = item.data();
    const row = document.createElement("div");
    row.className = "dashboard-item";
    const title = document.createElement("strong");
    title.textContent = p.title || "جائزة";
    const detail = document.createElement("span");
    detail.textContent = p.description || "جائزة من إدارة LAMMA";
    row.append(title, detail);
    prizeList.append(row);
  });

  const topQuery = query(collection(db, "leaderboard"), orderBy("points", "desc"), limit(10));
  const topDocs = await getDocs(topQuery);
  const leaderboard = $("playerLeaderboard");
  leaderboard.replaceChildren();
  let position = 0;
  topDocs.forEach(item => {
    position += 1;
    const p = item.data();
    const row = document.createElement("div");
    row.className = "leaderboard-row";
    const place = document.createElement("b");
    place.textContent = `#${position}`;
    const name = document.createElement("span");
    name.textContent = p.displayName || "لاعب";
    const score = document.createElement("strong");
    score.textContent = `${Number(p.points || 0).toLocaleString("ar")} نقطة`;
    row.append(place, name, score);
    leaderboard.append(row);
  });
}

if (loginButton) {
  loginButton.addEventListener("click", async () => {
    loginButton.disabled = true;
    setStatus("جارٍ الاتصال بحساب Google...");
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("LAMMA Google login:", error);
      setStatus(errorText(error));
    } finally { loginButton.disabled = false; }
  });
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      await signOut(auth);
      if (dashboard) dashboard.hidden = true;
      setStatus("تم تسجيل الخروج.");
    } catch (error) { setStatus(errorText(error)); }
  });
}

setPersistence(auth, browserLocalPersistence).catch(console.warn);

onAuthStateChanged(auth, async user => {
  if (!loginButton || !userInfo) return;
  if (!user) {
    loginButton.hidden = false;
    userInfo.hidden = true;
    if (dashboard) dashboard.hidden = true;
    setStatus("تسجيل دخول آمن باستخدام حساب Google");
    return;
  }
  loginButton.hidden = true;
  userInfo.hidden = false;
  $("userName").textContent = user.displayName || "مستخدم LAMMA";
  $("userEmail").textContent = user.email || "";
  const photo = $("userPhoto");
  if (user.photoURL) { photo.src = user.photoURL; photo.hidden = false; }
  else { photo.hidden = true; photo.removeAttribute("src"); }
  setStatus("تم تسجيل الدخول. جارٍ تحميل حسابك...");
  try {
    await ensurePlayer(user);
    await loadPlayerDashboard(user);
    setStatus("مرحباً بك! تم تحميل نقاطك ومبارياتك وجوائزك.");
  } catch (error) {
    console.error("LAMMA dashboard:", error);
    setStatus(`تم تسجيل الدخول، لكن تعذر تحميل بعض البيانات. ${errorText(error)}`);
  }
});

export { auth, db, functions, ensurePlayer, rankName };
