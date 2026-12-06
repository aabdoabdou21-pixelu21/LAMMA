document.getElementById('codeForm')?.addEventListener('submit',e=>{
  e.preventDefault();
  const input=document.getElementById('accessCode');
  const message=document.getElementById('codeMessage');
  const code=input.value.trim().toUpperCase();
  let keys=[];
  try{keys=JSON.parse(localStorage.getItem('lamma_access_keys_v1')||'[]')}catch{}
  if(!code){message.textContent='أدخل رمز الدخول أولاً.';return}
  if(keys.includes(code)){
    message.textContent='تم قبول الرمز على هذا المتصفح. ربط الحسابات الدائم يحتاج خادماً وقاعدة بيانات.';
    input.value='';
  }else message.textContent='الرمز غير موجود في قائمة هذا المتصفح.';
});