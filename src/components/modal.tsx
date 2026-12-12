"use client";
import {useEffect,useId,useRef,type ReactNode} from "react";
import {createPortal} from "react-dom";

export function Modal({open,onClose,title,description,children,analyticsIgnore=false}:{open:boolean;onClose:()=>void;title:string;description?:string;children:ReactNode;analyticsIgnore?:boolean}){
 const ref=useRef<HTMLDialogElement>(null),titleId=useId(),descriptionId=useId();
 useEffect(()=>{
  if(!open)return;
  const dialog=ref.current;if(!dialog)return;
  const opener=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const previousOverflow=document.body.style.overflow;
  dialog.showModal();document.body.style.overflow="hidden";
  return()=>{dialog.close();document.body.style.overflow=previousOverflow;if(opener?.isConnected)opener.focus();};
 },[open]);
 if(!open)return null;
 return createPortal(<dialog ref={ref} className="app-dialog" data-analytics-ignore={analyticsIgnore?"true":undefined} aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined} onCancel={event=>{event.preventDefault();onClose();}} onKeyDown={event=>{
  if(event.key!=="Tab")return;
  const items=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')).filter(item=>item.getClientRects().length>0);
  const first=items[0],last=items[items.length-1];
  if(!first){event.preventDefault();return;}
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 }} onClick={event=>{
  if(event.target!==event.currentTarget)return;
  const rect=event.currentTarget.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose();
 }}><div className="dialog-header"><div><h2 id={titleId}>{title}</h2>{description&&<p id={descriptionId}>{description}</p>}</div><button type="button" className="dialog-close" onClick={onClose} aria-label="关闭弹窗"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div><div className="dialog-body">{children}</div></dialog>,document.body);
}
