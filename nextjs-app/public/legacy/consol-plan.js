'use strict';
(()=>{
 const $=id=>document.getElementById(id);let plan=null,tab='withoutHouses';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const TABS=[['withoutHouses','Master รอ House'],['advance','Advance Master'],['houses','House ยังไม่ผูก Master']];
 const thDate=v=>v?new Date(v).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}):'';
 const edoc=h=>[['RLD',h.edocRld],['CIN',h.edocCin],['INV',h.edocInv]].map(([k,v])=>k+(v===true?' ✓':v===false?' ✗':' -')).join(' · ');
 function rows(){
  const q=$('q').value.trim().toUpperCase();
  const hit=o=>!q||Object.values(o).some(v=>String(v??'').toUpperCase().includes(q));
  if(tab==='houses')return (plan.houses||[]).filter(hit);
  return (plan.masters||[]).filter(m=>m.section===tab).filter(hit);
 }
 function render(){
  if(!plan){$('table').innerHTML='';return;}
  const list=rows(),shown=list.slice(0,500);
  $('tabs').innerHTML=TABS.map(([k,l])=>`<button class="${k===tab?'on':''}" data-tab="${k}">${l} (${k==='houses'?(plan.houses||[]).length:(plan.masters||[]).filter(m=>m.section===k).length})</button>`).join('');
  $('tabs').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();});
  let head,body;
  if(tab==='houses'){
   head='<th>HAWB</th><th>ปลายทาง</th><th>ชิ้น</th><th>น้ำหนัก (kg)</th><th>CBM</th><th>Back by · ETA BKK</th><th>ผู้ส่ง</th><th>ผู้รับ</th><th>Edoc</th><th>ในระบบ</th>';
   body=shown.map(h=>`<tr><td>${esc(h.hawb)}</td><td>${esc(h.destAirport)}</td><td>${esc(h.pieceCount)}</td><td>${esc(h.weight)}</td><td>${esc(h.cbm)}</td><td>${esc(h.backBy)}</td><td>${esc(h.shipper)}</td><td>${esc(h.consignee)}</td><td class="muted">${esc(edoc(h))}</td><td>${h.jobHouseNumber?`<span class="tag">มีงาน ${esc(h.jobHouseNumber)}${h.jobMawbNumber?' · '+esc(h.jobMawbNumber):''}</span>`:''}</td></tr>`).join('');
  }else{
   head='<th>IC</th><th>Master</th><th>ไฟลท์</th><th>วันที่บิน</th><th>ETD</th><th>ปลายทาง</th><th>ผู้ส่ง</th><th>ผู้รับ</th><th>หมายเหตุ</th><th>ในระบบ</th>';
   body=shown.map(m=>`<tr><td>${esc(m.ic)}</td><td>${m.mawbNumber?esc(m.mawbNumber):'<span class="tag warn">ยังไม่มี</span>'}</td><td>${esc(m.flightNo)}</td><td>${esc(m.flightDate)}</td><td>${esc(m.etd)}</td><td>${esc(m.destAirport)}</td><td>${esc(m.shipper)}</td><td>${esc(m.consignee)}</td><td>${esc(m.remarks)}</td><td>${(m.jobHouses||[]).length?`<span class="tag">มีงาน ${m.jobHouses.length} House</span>`:''}</td></tr>`).join('');
  }
  $('table').innerHTML=list.length?`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${list.length>shown.length?`<p class="muted">แสดง ${shown.length} จาก ${list.length} รายการ พิมพ์ค้นหาเพื่อกรอง</p>`:''}`:'<p class="muted">ไม่มีรายการ</p>';
 }
 async function load(){
  const token=localStorage.getItem('scdTransportWebSession');
  const r=await fetch('/api/import/consol-plan',{headers:token?{Authorization:'Bearer '+token}:{}});const d=await r.json();
  if(!r.ok)throw new Error(d.error||'โหลดไม่สำเร็จ');
  plan=d.plan;
  if(!plan){$('status').textContent='ยังไม่มีแผน Consol นำเข้าไฟล์ Consol Planning ก่อน';return;}
  const rep=plan.lastReport||{};
  $('summary').textContent=`ไฟล์ ${plan.fileName||'-'} · อัปเดต ${thDate(plan.updatedAt)} · รอบล่าสุด: Master ใหม่ ${rep.newMasters||0} · ได้เลข Master ${rep.mawbAssigned||0} · เปลี่ยนไฟลท์ ${rep.flightChanged||0} · House ที่ตรงกับงานในระบบ ${rep.housesInJobs||0}`;
  $('status').textContent='โหลดแผนแล้ว';render();
 }
 $('q').oninput=render;
 load().catch(e=>{$('status').textContent=e.message;});
})();
