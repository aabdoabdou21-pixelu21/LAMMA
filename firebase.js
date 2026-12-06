import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Firebase project: LAMMA (lamma-34e2b)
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
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const loginButton = document.getElementById("googleLogin");
const logoutButton = document.getElementById("logout");
const statusBox = document.getElementById("googleStatus");
const userInfo = document.getElementById("userInfo");
const userPhoto = document.getElementById("userPhoto");
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");

function explainError(error) {
  const messages = {
    "auth/unauthorized-domain": "هذا الدومين غير مضاف في Firebase. أضف aabdoabdou21-pixelu21.github.io إلى Authorized domains.",
    "auth/popup-blocked": "المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة للموقع ثم أعد المحاولة.",
    "auth/popup-closed-by-user": "أغلقت نافذة تسجيل الدخول قبل إكمال العملية.",
    "auth/operation-not-allowed": "مزود Google غير مفعّل. فعّله من Authentication ثم Sign-in providers.",
    "auth/network-request-failed": "تعذر الاتصال. تحقق من الإنترنت وحاول مجدداً."
  };
  return messages[error.code] || `تعذر تسجيل الدخول (${error.code || "unknown"}). ${error.message || ""}`;
}

if (loginButton) {
  loginButton.addEventListener("click", async () => {
    loginButton.disabled = true;
    if (statusBox) statusBox.textContent = "جارٍ فتح نافذة Google...";
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("LAMMA Google sign-in:", error);
      if (statusBox) statusBox.textContent = explainError(error);
    } finally {
      loginButton.disabled = false;
    }
  });
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      await signOut(auth);
      if (statusBox) statusBox.textContent = "تم تسجيل الخروج من حساب Google.";
    } catch (error) {
      console.error("LAMMA sign-out:", error);
      if (statusBox) statusBox.textContent = "تعذر تسجيل الخروج. حاول مجدداً.";
    }
  });
}

setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.warn("Could not set persistent Firebase session:", error);
});

onAuthStateChanged(auth, (user) => {
  if (!loginButton || !userInfo) return;

  if (user) {
    loginButton.hidden = true;
    userInfo.hidden = false;
    if (userName) userName.textContent = user.displayName || "مستخدم LAMMA";
    if (userEmail) userEmail.textContent = user.email || "";
    if (userPhoto) {
      if (user.photoURL) {
        userPhoto.src = user.photoURL;
        userPhoto.hidden = false;
      } else {
        userPhoto.hidden = true;
        userPhoto.removeAttribute("src");
      }
    }
    if (statusBox) statusBox.textContent = "تم تسجيل الدخول بنجاح إلى LAMMA.";
  } else {
    loginButton.hidden = false;
    userInfo.hidden = true;
    if (statusBox) statusBox.textContent = "تسجيل دخول آمن باستخدام حساب Google";
  }
});
