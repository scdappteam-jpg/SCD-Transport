"use client";

import {useEffect,useState} from "react";
import Script from "next/script";
import styles from "./styles.module.css";

const DEVICE_KEY="scdAttendanceDeviceToken";
const SESSION_KEY="scdTransportMobileSession";
// The open forgot-PIN request of this phone: its status token, the code and when it was sent.
const RESET_KEY="scdPinResetRequest";
type ResetRequest={token:string;login:string;at:string;status:"Pending"|"Done"};
const RESET_MAX_AGE_MS=3*24*60*60*1000;
function readReset():ResetRequest|null{
 try{const value=JSON.parse(localStorage.getItem(RESET_KEY)||"null") as ResetRequest|null;if(!value?.token||Date.now()-Date.parse(value.at)>RESET_MAX_AGE_MS){localStorage.removeItem(RESET_KEY);return null;}return value;}catch{return null;}
}
const timeOf=(iso:string)=>new Date(iso).toLocaleString("th-TH",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
type Identity={code:string;name:string;nickname?:string;position?:string;department?:string};
type LoginResult={token?:string;sharedDevice?:boolean;identity?:Identity;user?:{id:string;code?:string;name:string;nickname?:string;role?:string;status?:string;mustChangePin?:boolean;mustChangePassword?:boolean};error?:string};

function deviceToken(){
 let value=localStorage.getItem(DEVICE_KEY)||"";
 if(!value){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);value=btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");localStorage.setItem(DEVICE_KEY,value);}
 return value;
}

function deviceLabel(){
 const platform=navigator.userAgentData?.platform||navigator.platform||"Mobile";
 return `${platform} · ${navigator.userAgent.includes("Android")?"Android":navigator.userAgent.includes("iPhone")?"iPhone":"Browser"}`;
}

export default function AttendanceAuthPage(){
 const [login,setLogin]=useState("");const [pin,setPin]=useState("");const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);const [pending,setPending]=useState<LoginResult|null>(null);const [nextPin,setNextPin]=useState("");const [confirmPin,setConfirmPin]=useState("");const [showPin,setShowPin]=useState(false);const [sharedWarning,setSharedWarning]=useState<LoginResult|null>(null);const [reset,setReset]=useState<ResetRequest|null>(null);const [confirmMe,setConfirmMe]=useState<LoginResult|null>(null);
 // Show this phone's open forgot-PIN request, and check it every 20 s until Admin has reset the PIN.
 // Read after the first paint: localStorage does not exist while the page is prerendered.
 useEffect(()=>{const timer=setTimeout(()=>{const saved=readReset();if(saved){setReset(saved);setLogin(current=>current||saved.login);}},0);return()=>clearTimeout(timer);},[]);
 useEffect(()=>{
  if(!reset||reset.status==="Done")return;
  let stopped=false;
  const check=async()=>{try{const response=await fetch(`/api/auth/device/forgot-pin/status?token=${encodeURIComponent(reset.token)}`,{cache:"no-store"});const data=await response.json() as {status?:string};if(!stopped&&data.status==="Done"){const done={...reset,status:"Done" as const};localStorage.setItem(RESET_KEY,JSON.stringify(done));setReset(done);}}catch{/* try again on the next tick */}};
  check();const timer=setInterval(check,20000);
  return()=>{stopped=true;clearInterval(timer);};
 },[reset]);
 // "ลืมรหัส": ask Admin to reset the PIN. Needs the employee code only.
 async function forgotPin(){
  if(!login.trim()){setStatus("กรอกรหัสพนักงานก่อน แล้วกด ลืมรหัส อีกครั้ง");return;}
  setBusy(true);setStatus("กำลังส่งคำขอรีเซ็ตรหัส…");
  try{const response=await fetch("/api/auth/device/forgot-pin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({login})});const data=await response.json().catch(()=>({})) as {message?:string;error?:string;token?:string};if(!response.ok)throw new Error(data.error||"ส่งคำขอไม่สำเร็จ กรุณาลองอีกครั้ง");setStatus("");if(data.token){const next:ResetRequest={token:data.token,login:login.trim(),at:new Date().toISOString(),status:"Pending"};localStorage.setItem(RESET_KEY,JSON.stringify(next));setReset(next);}else setStatus(data.message||"ส่งคำขอรีเซ็ตรหัสถึงแอดมินแล้ว");}
  catch(error){setStatus(error instanceof Error?error.message:"ส่งคำขอไม่สำเร็จ");}finally{setBusy(false);}
 }
 async function begin(event:React.FormEvent){
  event.preventDefault();setBusy(true);setStatus("กำลังตรวจสอบ PIN และอุปกรณ์…");
  try{
   if(!/^\d{6}$/.test(pin))throw new Error("PIN ต้องเป็นตัวเลข 6 หลัก");
   // Never leave the phone on "กำลังตรวจสอบ…" forever: give up after 40 s with a clear message.
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),40000);
   let response:Response;
   try{response=await fetch("/api/auth/device/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({login,pin,deviceToken:deviceToken(),deviceLabel:deviceLabel()}),signal:controller.signal});}
   catch{throw new Error(controller.signal.aborted?"ระบบตอบช้ากว่าปกติ กรุณากดยืนยันอีกครั้ง":"เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วกดอีกครั้ง");}
   finally{clearTimeout(timer);}
   const data=await response.json().catch(()=>({})) as LoginResult;if(!response.ok)throw new Error(data.error||"ยืนยันอุปกรณ์ไม่ได้ กรุณากดอีกครั้ง");
   localStorage.setItem(SESSION_KEY,data.token||"");localStorage.removeItem(RESET_KEY);
   // Right PIN: first ask "is this you?" with the code and name, so nobody signs in as someone else by mistake.
   setStatus("");setConfirmMe(data);

  }catch(error){setStatus(error instanceof Error?error.message:"ยืนยันไม่ได้");}finally{setBusy(false);}
 }
 // "ใช่ ฉันเอง": go on (shared-phone warning first when this phone is someone else's too).
 function confirmIdentity(){
  const data=confirmMe;setConfirmMe(null);if(!data)return;
  if(data.sharedDevice){setSharedWarning(data);return;}
  continueAfterLogin(data);
 }
 // "ไม่ใช่ฉัน": the server ends this session and undoes the phone binding; back to the empty form.
 async function rejectIdentity(){
  const data=confirmMe;if(!data)return;setBusy(true);
  try{const response=await fetch("/api/auth/not-me",{method:"POST",headers:{Authorization:`Bearer ${data.token||""}`}});if(!response.ok&&response.status!==401){const body=await response.json().catch(()=>({})) as {error?:string};throw new Error(body.error||"ยกเลิกไม่สำเร็จ กรุณากดอีกครั้ง");}
   localStorage.removeItem(SESSION_KEY);setConfirmMe(null);setLogin("");setPin("");
   setStatus("ยกเลิกแล้ว ยังไม่ได้ลงเวลา กรอกรหัสพนักงานของตัวเองให้ถูก แล้วใส่ PIN อีกครั้ง");}
  catch(error){setStatus(error instanceof Error?error.message:"ยกเลิกไม่สำเร็จ");}finally{setBusy(false);}
 }
 function continueAfterLogin(data:LoginResult){
  if(data.user?.mustChangePin||data.user?.mustChangePassword){setPending(data);setStatus("เข้าใช้ครั้งแรก กรุณาตั้ง PIN ใหม่ก่อนใช้งาน");return;}
  localStorage.setItem("scdTransportMobileAuth","ok");localStorage.setItem("smartLogisticsMobileUser",data.user?.id||"");
  if(data.user)localStorage.setItem("smartLogisticsMobileUserProfile",JSON.stringify({...data.user,status:data.user.status||"Active"}));
  setStatus("ยืนยันสำเร็จ กำลังเปิดหน้าลงเวลา…");location.replace("/legacy/mobile.html?view=attendance&verified=device");
 }
 async function saveCredential(event:React.FormEvent){
  event.preventDefault();if(!/^\d{6}$/.test(nextPin)){setStatus("PIN ต้องเป็นตัวเลข 6 หลัก");return;}if(nextPin!==confirmPin){setStatus("PIN ทั้งสองช่องไม่ตรงกัน");return;}if(!pending?.token){setStatus("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");return;}setBusy(true);setStatus("กำลังบันทึกรหัสเดียวสำหรับทุกระบบ…");
  try{const response=await fetch("/api/auth/change-password",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${pending.token}`},body:JSON.stringify({password:nextPin})});const data=await response.json();if(!response.ok)throw new Error(data.error||"บันทึก PIN ไม่สำเร็จ");localStorage.setItem("scdTransportMobileAuth","ok");localStorage.setItem("smartLogisticsMobileUser",pending.user?.id||"");if(pending.user)localStorage.setItem("smartLogisticsMobileUserProfile",JSON.stringify({...pending.user,mustChangePin:false,mustChangePassword:false,status:pending.user.status||"Active"}));setStatus("ตั้ง PIN สำเร็จ กำลังเปิดหน้าลงเวลา…");location.replace("/legacy/mobile.html?view=attendance&verified=device");}catch(error){setStatus(error instanceof Error?error.message:"บันทึก PIN ไม่สำเร็จ");}finally{setBusy(false);}
 }
 return <main className={styles.page}><Script id="camera-browser-guide" src="/legacy/browser-guide.js?v=20261210" strategy="afterInteractive"/><section className={styles.card}>
  <div className={styles.brand}>SCD</div><h1>ลงเวลาพนักงาน</h1><p>QR นี้ใช้เปิดระบบเท่านั้น กรอกรหัสพนักงานและ PIN เพื่อยืนยันอุปกรณ์ประจำตัว</p>
  {reset&&!pending?<div className={reset.status==="Done"?`${styles.resetCard} ${styles.resetDone}`:styles.resetCard} role="status" aria-live="polite">
   <ol className={styles.resetSteps}>
    <li className={styles.stepDone}>ส่งคำขอแล้ว <small>{timeOf(reset.at)} · รหัส {reset.login}</small></li>
    <li className={reset.status==="Done"?styles.stepDone:styles.stepNow}>{reset.status==="Done"?"แอดมินรีเซ็ตรหัสให้แล้ว":"รอแอดมินรีเซ็ตรหัส"}{reset.status==="Done"?null:<small>หน้านี้เช็กให้อัตโนมัติ ไม่ต้องกดซ้ำ</small>}</li>
    <li className={reset.status==="Done"?styles.stepNow:undefined}>ขอ PIN ชั่วคราวจากแอดมินหรือหัวหน้า แล้วใส่ในช่อง PIN ด้านล่าง ระบบจะให้ตั้ง PIN ใหม่</li>
   </ol>
   <button type="button" className={styles.resetCancel} onClick={()=>{localStorage.removeItem(RESET_KEY);setReset(null);}}>{reset.status==="Done"?"ซ่อน":"ยกเลิกการติดตาม"}</button>
  </div>:null}
  {!pending?<form onSubmit={begin} className={styles.form}><label>รหัสพนักงาน / Username<input value={login} onChange={e=>setLogin(e.target.value)} autoComplete="username" required placeholder="สแกนบัตรหรือพิมพ์รหัส"/></label><label>PIN ตัวเลข 6 หลัก<span className={styles.pinWrap}><input value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="current-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><button disabled={busy}>{busy?"กำลังตรวจสอบ…":"ยืนยัน PIN และเข้าหน้าลงเวลา"}</button><button type="button" className={styles.forgot} onClick={forgotPin} disabled={busy}>ลืมรหัส</button><a href="/legacy/mobile.html">กลับศูนย์รวมพนักงาน</a></form>:<form onSubmit={saveCredential} className={styles.form}><h2>ตั้ง PIN ครั้งแรก</h2><p>PIN ใหม่นี้ใช้ชุดเดียวกันทั้งระบบงาน ทะเบียนบุคลากร และการลงเวลา</p><label>PIN ใหม่ 6 หลัก<span className={styles.pinWrap}><input value={nextPin} onChange={e=>setNextPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="new-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><label>ยืนยัน PIN ใหม่<span className={styles.pinWrap}><input value={confirmPin} onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="new-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><button disabled={busy}>{busy?"กำลังบันทึก…":"บันทึก PIN และเข้าใช้งาน"}</button></form>}
  <p className={styles.status} role="status">{status}</p>{confirmMe?<IdentityDialog data={confirmMe} busy={busy} onYes={confirmIdentity} onNo={rejectIdentity}/>:null}{sharedWarning?<div className={styles.overlay} role="alertdialog" aria-modal="true" aria-labelledby="shared-title" aria-describedby="shared-body"><div className={styles.dialog}>
   <h2 id="shared-title">เครื่องนี้มีพนักงานคนอื่นใช้ลงเวลาด้วย</h2>
   <p id="shared-body">ไม่ควรใช้โทรศัพท์เครื่องเดียวกันลงเวลาแทนกัน ให้แต่ละคนใช้เครื่องของตัวเอง ระบบบันทึกการใช้เครื่องร่วมกันและแจ้งหัวหน้ากับแอดมินแล้ว</p>
   <button type="button" autoFocus onClick={()=>{const data=sharedWarning;setSharedWarning(null);continueAfterLogin(data);}}>รับทราบ ใช้งานต่อ</button>
  </div></div>:null}
  <small>อุปกรณ์ที่ใช้ยืนยันจะถูกผูกกับบัญชีนี้อัตโนมัติ เปลี่ยนโทรศัพท์ได้เองโดยยืนยัน PIN บนเครื่องใหม่ ระบบบันทึกการเปลี่ยนเครื่องไว้ให้หัวหน้าตรวจ</small>
 </section></main>;
}

// "ใช่คุณหรือไม่": shown after a right PIN, before anything else happens.
function IdentityDialog({data,busy,onYes,onNo}:{data:LoginResult;busy:boolean;onYes:()=>void;onNo:()=>void}){
 const who=data.identity||{code:data.user?.code||"",name:data.user?.name||"",nickname:data.user?.nickname||""};
 const job=[who.position,who.department].filter(Boolean).join(" · ");
 return <div className={styles.overlay} role="alertdialog" aria-modal="true" aria-labelledby="me-title" aria-describedby="me-card"><div className={`${styles.dialog} ${styles.meDialog}`}>
  <h2 id="me-title">ใช่คุณหรือไม่</h2>
  <p>ตรวจชื่อให้ตรงกับตัวเองก่อนลงเวลา</p>
  <dl id="me-card" className={styles.meCard}>
   <dt>รหัสพนักงาน</dt><dd className={styles.meCode}>{who.code||"-"}</dd>
   <dt>ชื่อ-นามสกุล</dt><dd className={styles.meName}>{who.name||"-"}</dd>
   {who.nickname?<><dt>ชื่อเล่น</dt><dd>{who.nickname}</dd></>:null}
   {job?<><dt>ตำแหน่ง</dt><dd>{job}</dd></>:null}
  </dl>
  <button type="button" autoFocus onClick={onYes} disabled={busy}>ใช่ ฉันเอง · ไปต่อ</button>
  <button type="button" className={styles.meNo} onClick={onNo} disabled={busy}>{busy?"กำลังยกเลิก…":"ไม่ใช่ฉัน · กรอกรหัสใหม่"}</button>
 </div></div>;
}

// Eye button: show or hide the PIN while typing (all PIN boxes on this page together).
function PinEye({shown,toggle}:{shown:boolean;toggle:()=>void}){
 return <button type="button" className={styles.pinEye} onClick={toggle} aria-label={shown?"ซ่อน PIN":"แสดง PIN"} aria-pressed={shown} title={shown?"ซ่อน PIN":"แสดง PIN"}>
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>{shown?null:<path d="M3 3l18 18"/>}</svg>
 </button>;
}

declare global{interface Navigator{userAgentData?:{platform?:string}}}
