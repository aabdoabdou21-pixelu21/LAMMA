(()=>{
  const STORAGE_KEY='lamma_access_keys_v1';
  const list=document.getElementById('codeList');
  if(!list)return;
  const count=document.getElementById('codeCount');
  const message=document.getElementById('codeMessageAdmin');
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const read=()=>{try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]')}catch{return []}};
  let codes=read();
  const save=()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify(codes));render()};
  const makeCode=()=>{const bytes=new Uint8Array(12);crypto.getRandomValues(bytes);let raw='';for(const b of bytes)raw+=alphabet[b%alphabet.length];return 'LAMMA-'+raw.slice(0,4)+'-'+raw.slice(4,8)+'-'+raw.slice(8,12)};
  function render(){count.textContent=`${codes.length} رمز محفوظ`;list.replaceChildren();codes.forEach((code,i)=>{const row=document.createElement('div');row.className='code-row-admin';const label=document.createElement('code');label.textContent=code;const status=document.createElement('span');status.textContent='جاهز';const copy=document.createElement('button');copy.type='button';copy.className='mini-action';copy.textContent='نسخ';copy.addEventListener('click',()=>navigator.clipboard.writeText(code).then(()=>message.textContent='تم نسخ الرمز.').catch(()=>message.textContent='تعذر النسخ؛ انسخ الرمز يدوياً.'));row.append(label,status,copy);list.append(row)})}
  document.getElementById('generate500')?.addEventListener('click',()=>{const existing=new Set(codes);let added=0;while(added<500){const code=makeCode();if(!existing.has(code)){existing.add(code);codes.push(code);added++}}save();message.textContent='تم إنشاء 500 رمز دخول فريد وحفظها في هذا المتصفح.'});
  document.getElementById('generateCode')?.addEventListener('click',()=>{const input=document.getElementById('newCode');const value=input.value.trim().toUpperCase();if(!value){message.textContent='أدخل رمزاً مخصصاً أو استخدم زر إنشاء 500 KEY.';return}if(codes.includes(value)){message.textContent='هذا الرمز موجود بالفعل.';return}codes.push(value);input.value='';save();message.textContent='تمت إضافة الرمز.'});
  document.getElementById('copyCodes')?.addEventListener('click',()=>{if(!codes.length){message.textContent='لا توجد رموز لنسخها.';return}navigator.clipboard.writeText(codes.join('\n')).then(()=>message.textContent='تم نسخ جميع الرموز.').catch(()=>message.textContent='تعذر النسخ من المتصفح.')});
  document.getElementById('downloadCodes')?.addEventListener('click',()=>{if(!codes.length){message.textContent='لا توجد رموز لتحميلها.';return}const blob=new Blob([codes.join('\n')+'\n'],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LAMMA-500-KEYS.txt';a.click();URL.revokeObjectURL(url)});
  render();
})();