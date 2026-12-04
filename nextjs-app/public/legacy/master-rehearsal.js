'use strict';
(()=>{
 const $=id=>document.getElementById(id);let masters=[],master='',plan,archiveId,busy=false,url;
 const status=text=>{$('status').textContent=text;};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const normal=v=>{const d=String(v||'').replace(/\D/g,''),sit=/^\s*SIT/i.test(String(v||''));return (sit?d.length>=4&&d.length<=11:d.length===11)?(sit?'SIT-':'')+d.slice(0,3)+'-'+d.slice(3):'';};
 const enable=()=>{$('reset').disabled=busy||!archiveId||!$('saved').checked||normal($('confirm').value)!==master;};
 async function request(body,query){const token=localStorage.getItem('scdTransportWebSession');const r=await fetch('/api/admin/master-rehearsal'+(query?'?master='+encodeURIComponent(query):''),{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.error||'ดำเนินการไม่สำเร็จ');return d;}
 async function run(fn){busy=true;enable();$('inspect').disabled=true;$('backup').disabled=true;try{await fn();}catch(e){status(e.message);}finally{busy=false;$('inspect').disabled=false;$('backup').disabled=!plan||!!archiveId;enable();}}
 const thDate=v=>v?new Date(v).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}):'';
 function renderMasters(){
  $('masters').innerHTML=masters.length?masters.map(m=>`<button class="pick${m.master===master?' on':''}" data-master="${esc(m.master)}">Master ${esc(m.master)} · ${m.houseNumbers.length} House<br><span class="muted">ลงทะเบียน ${esc(thDate(m.registeredAt))}</span></button>`).join(''):'<p class="muted">ยังไม่มี Master ทดสอบ ลงทะเบียนด้านล่างก่อน</p>';
  $('masters').querySelectorAll('[data-master]').forEach(b=>b.onclick=()=>select(b.dataset.master));
 }
 function renderArchives(){
  const m=masters.find(x=>x.master===master),list=(m?.archives||[]).slice().reverse();
  $('archives').innerHTML=list.length?'Backup ของ Master นี้:<ul>'+list.map(a=>`<li><code>${esc(a.id)}</code> · ${esc(a.status)} · ${esc(thDate(a.resetAt||a.createdAt))}</li>`).join('')+'</ul>':'ยังไม่มี Backup ของ Master นี้';
  const last=list.find(a=>a.status==='Reset');if(last&&!$('restoreId').value)$('restoreId').value=last.id;
 }
 function select(m){
  master=m;plan=undefined;archiveId=undefined;$('scope').textContent='';$('confirm').value='';$('saved').checked=false;$('saved').disabled=true;$('restoreId').value='';$('download').hidden=true;$('backupDetails').hidden=true;
  const entry=masters.find(x=>x.master===m);$('selMaster').textContent=m;$('selHouses').textContent='House: '+(entry?.houseNumbers||[]).join(', ');$('confirm').placeholder=m;
  $('work').hidden=false;$('undo').hidden=false;renderMasters();renderArchives();enable();status('เลือก Master '+m+' แล้ว กดตรวจขอบเขตก่อน');
 }
 function renderMutes(list){
  $('mutes').innerHTML=list.length?'<ul>'+list.map(m=>`<li>Master ${esc(m.master)} · ${m.houseNumbers.length} House · ปิดตั้งแต่ ${esc(thDate(m.mutedAt))} <button class="ghost" data-unmute="${esc(m.master)}">เปิดแจ้งเตือนกลับ</button></li>`).join('')+'</ul>':'<p class="muted">ยังไม่มี Master ที่ปิดแจ้งเตือนภายนอก</p>';
  $('mutes').querySelectorAll('[data-unmute]').forEach(b=>b.onclick=()=>run(async()=>{const m=b.dataset.unmute;if(!window.confirm('เปิดแจ้งเตือนภายนอกของ Master '+m+' กลับ?\nแจ้งเตือนของ Master นี้จะส่ง LINE · Telegram · อีเมลตามปกติ'))return;const d=await request({action:'unmute',master:m});renderMutes(d.mutes||[]);status('เปิดแจ้งเตือนภายนอกของ Master '+m+' กลับแล้ว');}));
 }
 $('mute').onclick=()=>run(async()=>{const m=normal($('muteMaster').value);if(!m)throw new Error('ใส่เลข Master 11 หลัก เช่น 160-20358892');const d=await request({action:'mute',master:m});$('muteMaster').value='';renderMutes(d.mutes||[]);status('ปิดแจ้งเตือนภายนอกของ Master '+m+' แล้ว เริ่มเทสได้');});
 async function load(keep){const d=await request();masters=d.masters||[];renderMasters();renderMutes(d.mutes||[]);if(keep&&masters.some(m=>m.master===keep)){master=keep;renderMasters();renderArchives();}else status(masters.length?'เลือก Master ทดสอบที่ต้องการรีเซ็ต':'ยังไม่มี Master ทดสอบ ลงทะเบียนก่อน');}
 $('register').onclick=()=>run(async()=>{const m=normal($('newMaster').value);if(!m)throw new Error('ใส่เลข Master 11 หลัก เช่น 160-19207930');if(!window.confirm('ยืนยันว่า Master '+m+' เป็นงานทดสอบเท่านั้น?\nระบบจะตรวจว่าทุก House จัดคนขับ SIT แล้ว และบิลเป็นบิลทดสอบที่ไม่เคยส่งออก\nรีเซ็ตแล้ว งานของ Master นี้จะกลับไปรอ CS'))return;const d=await request({action:'register',master:m,confirm:'TEST:'+m});$('newMaster').value='';await load();select(d.master);status('ลงทะเบียน Master '+d.master+' แล้ว '+d.houseNumbers.length+' House กดตรวจขอบเขตต่อได้เลย');});
 $('inspect').onclick=()=>run(async()=>{plan=await request(null,master);archiveId=undefined;$('saved').checked=false;$('saved').disabled=true;$('scope').textContent=JSON.stringify(plan,null,2);status('ตรวจขอบเขตแล้ว ยังไม่เปลี่ยนสถานะงาน กรุณาสำรองก่อน');});
 $('backup').onclick=()=>run(async()=>{status('กำลังอ่านและตรวจไฟล์หลักฐานทุกไฟล์ กรุณารอ');const d=await request({action:'backup',master,sha256:plan.sha256});if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(new Blob([JSON.stringify(d.backup,null,2)],{type:'application/json'}));const a=$('download');a.href=url;a.download=d.filename;a.hidden=false;a.click();archiveId=d.archiveId;$('backupJson').value=JSON.stringify(d.backup,null,2);$('backupDetails').hidden=false;$('restoreId').value=archiveId;$('saved').disabled=false;status('บันทึก Backup กลางแล้ว และดาวน์โหลดไฟล์ข้อมูลพร้อมหลักฐาน '+d.backup.files.length+' ไฟล์ กรุณาตรวจไฟล์ก่อนรีเซ็ต');});
 $('reset').onclick=()=>run(async()=>{const d=await request({action:'reset',archiveId,confirm:'RESET:'+master});plan=undefined;archiveId=undefined;$('saved').disabled=true;await load(master);status('รีเซ็ตสำเร็จ '+d.houseNumbers.length+' House เป็น PendingCSApproval · Backup '+d.archiveId+' · เริ่มทำเองที่คิว CS ได้เลย');});
 $('saved').onchange=enable;$('confirm').oninput=enable;
 $('resumeReset').onclick=()=>run(async()=>{const d=await request({action:'reset',archiveId:$('restoreId').value.trim(),confirm:'RESET:'+master});await load(master);status('ยืนยันรอ CS แล้ว '+d.houseNumbers.length+' House · Backup '+d.archiveId);});
 $('restore').onclick=()=>run(async()=>{if(!window.confirm('กู้สถานะเดิมเฉพาะ Master '+master+' ก่อนเริ่มรอบใหม่?'))return;const d=await request({action:'restore',archiveId:$('restoreId').value.trim(),confirm:'RESTORE:'+master});await load(master);status('กู้สถานะเดิมแล้ว Backup '+d.archiveId);});
 load().catch(e=>status(e.message));
})();
