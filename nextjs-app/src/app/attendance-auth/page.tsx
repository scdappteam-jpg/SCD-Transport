"use client";

import {useEffect, useState} from "react";
import styles from "./styles.module.css";

const DEVICE_KEY="scdAttendanceDeviceToken";
const SESSION_KEY="scdTransportMobileSession";
type LoginResult={token?:string;user?:{id:string;code?:string;name:string;nickname?:string;role?:string;status?:string;mustChangePin?:boolean;mustChangePassword?:boolean};error?:string};
type ChangeRequest={id:string;userId:string;userName:string;deviceLabel:string;requestedAt:string};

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
 const [login,setLogin]=useState("");const [pin,setPin]=useState("");const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);const [requests,setRequests]=useState<ChangeRequest[]>([]);const [canApprove,setCanApprove]=useState(false);const [pending,setPending]=useState<LoginResult|null>(null);const [nextPin,setNextPin]=useState("");const [confirmPin,setConfirmPin]=useState("");const [showPin,setShowPin]=useState(false);
 async function loadRequests(){
  const token=localStorage.getItem(SESSION_KEY);if(!token)return;
  const response=await fetch("/api/attendance/device-change/requests",{headers:{Authorization:`Bearer ${token}`}});
  if(!response.ok)return;const data=await response.json();setRequests(data.requests||[]);setCanApprove(true);
 }
 useEffect(()=>{const timer=window.setTimeout(()=>void loadRequests().catch(()=>undefined),0);return()=>window.clearTimeout(timer);},[]);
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
   localStorage.setItem(SESSION_KEY,data.token||"");
   if(data.user?.mustChangePin||data.user?.mustChangePassword){setPending(data);setStatus("เข้าใช้ครั้งแรก กรุณาตั้ง PIN ใหม่ก่อนใช้งาน");return;}
   localStorage.setItem("scdTransportMobileAuth","ok");localStorage.setItem("smartLogisticsMobileUser",data.user?.id||"");
   if(data.user)localStorage.setItem("smartLogisticsMobileUserProfile",JSON.stringify({...data.user,status:data.user.status||"Active"}));
   setStatus("ยืนยันสำเร็จ กำลังเปิดหน้าลงเวลา…");location.replace("/legacy/mobile.html?view=attendance&verified=device");
  }catch(error){setStatus(error instanceof Error?error.message:"ยืนยันไม่ได้");}finally{setBusy(false);}
 }
 async function saveCredential(event:React.FormEvent){
  event.preventDefault();if(!/^\d{6}$/.test(nextPin)){setStatus("PIN ต้องเป็นตัวเลข 6 หลัก");return;}if(nextPin!==confirmPin){setStatus("PIN ทั้งสองช่องไม่ตรงกัน");return;}if(!pending?.token){setStatus("Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");return;}setBusy(true);setStatus("กำลังบันทึกรหัสเดียวสำหรับทุกระบบ…");
  try{const response=await fetch("/api/auth/change-password",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${pending.token}`},body:JSON.stringify({password:nextPin})});const data=await response.json();if(!response.ok)throw new Error(data.error||"บันทึก PIN ไม่สำเร็จ");localStorage.setItem("scdTransportMobileAuth","ok");localStorage.setItem("smartLogisticsMobileUser",pending.user?.id||"");if(pending.user)localStorage.setItem("smartLogisticsMobileUserProfile",JSON.stringify({...pending.user,mustChangePin:false,mustChangePassword:false,status:pending.user.status||"Active"}));setStatus("ตั้ง PIN สำเร็จ กำลังเปิดหน้าลงเวลา…");location.replace("/legacy/mobile.html?view=attendance&verified=device");}catch(error){setStatus(error instanceof Error?error.message:"บันทึก PIN ไม่สำเร็จ");}finally{setBusy(false);}
 }
 async function decide(requestId:string,decision:"Approved"|"Rejected"){
  const token=localStorage.getItem(SESSION_KEY);if(!token)return;setBusy(true);
  try{const response=await fetch("/api/attendance/device-change/decide",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({requestId,decision})});const data=await response.json();if(!response.ok)throw new Error(data.error||"บันทึกผลไม่ได้");setStatus(decision==="Approved"?"อนุมัติเปลี่ยนอุปกรณ์แล้ว":"ปฏิเสธคำขอแล้ว");await loadRequests();}catch(error){setStatus(error instanceof Error?error.message:"บันทึกผลไม่ได้");}finally{setBusy(false);}
 }
 return <main className={styles.page}><section className={styles.card}>
  <div className={styles.brand}>SCD</div><h1>ลงเวลาพนักงาน</h1><p>QR นี้ใช้เปิดระบบเท่านั้น กรอกรหัสพนักงานและ PIN เพื่อยืนยันอุปกรณ์ประจำตัว</p>
  {!pending?<form onSubmit={begin} className={styles.form}><label>รหัสพนักงาน / Username<input value={login} onChange={e=>setLogin(e.target.value)} autoComplete="username" required placeholder="สแกนบัตรหรือพิมพ์รหัส"/></label><label>PIN ตัวเลข 6 หลัก<span className={styles.pinWrap}><input value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="current-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><button disabled={busy}>{busy?"กำลังตรวจสอบ…":"ยืนยัน PIN และเข้าหน้าลงเวลา"}</button><a href="/legacy/mobile.html">กลับศูนย์รวมพนักงาน</a></form>:<form onSubmit={saveCredential} className={styles.form}><h2>ตั้ง PIN ครั้งแรก</h2><p>PIN ใหม่นี้ใช้ชุดเดียวกันทั้งระบบงาน ทะเบียนบุคลากร และการลงเวลา</p><label>PIN ใหม่ 6 หลัก<span className={styles.pinWrap}><input value={nextPin} onChange={e=>setNextPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="new-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><label>ยืนยัน PIN ใหม่<span className={styles.pinWrap}><input value={confirmPin} onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,"").slice(0,6))} inputMode="numeric" autoComplete="new-password" type={showPin?"text":"password"} pattern="[0-9]{6}" required placeholder="••••••"/><PinEye shown={showPin} toggle={()=>setShowPin(v=>!v)}/></span></label><button disabled={busy}>{busy?"กำลังบันทึก…":"บันทึก PIN และเข้าใช้งาน"}</button></form>}
  <p className={styles.status} role="status">{status}</p><small>อุปกรณ์แรกจะถูกผูกกับบัญชีนี้อัตโนมัติ หากเปลี่ยนโทรศัพท์ต้องรอหัวหน้าหรือ Admin อนุมัติ</small>
  {canApprove&&<div className={styles.approvals}><h2>คำขอเปลี่ยนอุปกรณ์ ({requests.length})</h2>{requests.length===0?<p>ไม่มีคำขอรออนุมัติ</p>:requests.map(item=><div className={styles.request} key={item.id}><div><b>{item.userName}</b><br/><span>{item.deviceLabel}</span></div><div><button disabled={busy} onClick={()=>decide(item.id,"Approved")}>อนุมัติ</button><button className={styles.reject} disabled={busy} onClick={()=>decide(item.id,"Rejected")}>ปฏิเสธ</button></div></div>)}</div>}
 </section></main>;
}

// Eye button: show or hide the PIN while typing (all PIN boxes on this page together).
function PinEye({shown,toggle}:{shown:boolean;toggle:()=>void}){
 return <button type="button" className={styles.pinEye} onClick={toggle} aria-label={shown?"ซ่อน PIN":"แสดง PIN"} aria-pressed={shown} title={shown?"ซ่อน PIN":"แสดง PIN"}>
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>{shown?null:<path d="M3 3l18 18"/>}</svg>
 </button>;
}

declare global{interface Navigator{userAgentData?:{platform?:string}}}
