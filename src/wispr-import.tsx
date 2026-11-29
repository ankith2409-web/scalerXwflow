import { useEffect, useRef, useState } from 'react';
import { ApiError, jsonPost, request } from './voice';
import { Spinner } from './ui';
import { wisprCopy } from './workspace/wispr-copy';
import type { Locale } from './workspace/types';
import { parseWisprMeetings, parseWisprTranscript, type WisprMeeting } from './workspace/wispr-content';
export function WisprImport({onImport,language='en'}:{onImport:(value:string,meetingId:string)=>void;language?:Locale}){
  const c=wisprCopy[language];
  const [connected,setConnected]=useState(false),[available,setAvailable]=useState(false),[busy,setBusy]=useState(false);
  const [query,setQuery]=useState(''),[items,setItems]=useState<WisprMeeting[]>([]),[error,setError]=useState(''),[searched,setSearched]=useState(false);
  const [meetingId,setMeetingId]=useState('');
  const lifetime=useRef<AbortController|null>(null);
  const current=(signal:AbortSignal)=>lifetime.current?.signal===signal&&!signal.aborted;
  useEffect(()=>{
    const controller=new AbortController();lifetime.current=controller;
    const refresh=()=>request<{connected:boolean;available:boolean}>('/api/wispr/status',{signal:controller.signal})
      .then(value=>{if(current(controller.signal)){setConnected(value.connected);setAvailable(value.available);}})
      .catch(()=>{if(current(controller.signal))setAvailable(false);});
    void refresh();window.addEventListener('focus',refresh);
    // A request from a previous worker must never write into the next worker's draft.
    return()=>{controller.abort();if(lifetime.current===controller)lifetime.current=null;window.removeEventListener('focus',refresh);};
  },[]);
  async function run(task:(signal:AbortSignal)=>Promise<void>){
    const controller=lifetime.current;if(!controller||controller.signal.aborted)return;
    setBusy(true);setError('');
    try{await task(controller.signal);}catch(error){
      if(!current(controller.signal))return;
      if(error instanceof ApiError&&error.status===401){setConnected(false);setItems([]);setSearched(false);}
      setError((error as Error).message==='Transcript too long'?c.long:c.error);
    }finally{if(current(controller.signal))setBusy(false);}
  }
  async function load(id:string){await run(async signal=>{
    const result=await request<unknown>('/api/wispr/transcript',{...jsonPost({meeting_id:id}),signal});
    if(!current(signal))return;
    const text=parseWisprTranscript(result);if(!text)throw new Error('No transcript');onImport(text,id);
  });}
  if(!available)return <p className="muted">{c.unavailable}</p>;
  return <section className="wispr-connect" aria-label="Wispr Flow account" aria-busy={busy}>
    <h2>{c.title}</h2>
    <p className="muted">{c.help}</p>
    {!connected?<button className="quiet" type="button" disabled={busy} onClick={()=>{
      if(!lifetime.current||lifetime.current.signal.aborted)return;
      const popup=window.open('about:blank','workecho-wispr','width=600,height=720');
      if(popup)popup.opener=null;
      void run(async signal=>{try{const {url}=await request<{url:string}>('/api/wispr/connect',{method:'POST',signal});if(!current(signal)){popup?.close();return;}if(popup)popup.location.href=url;else window.location.assign(url);}catch(error){popup?.close();throw error;}});
    }}>{busy?<Spinner/>:null}{c.connect}</button>:<>
      <label className="field-label" htmlFor="wispr-query">{c.find}</label>
      <input id="wispr-query" className="line-input" value={query} maxLength={150} onChange={e=>setQuery(e.target.value)} />
      <button className="quiet" type="button" disabled={busy} onClick={()=>void run(async signal=>{
        const value=await request<unknown>('/api/wispr/meetings',{...jsonPost({query}),signal});if(!current(signal))return;setItems(parseWisprMeetings(value));setSearched(true);
      })}>{busy?<Spinner/>:null}{c.search}</button>
      {items.map(item=><button className="queue-item" key={item.id} type="button" disabled={busy} onClick={()=>void load(item.id)}>{item.title}</button>)}
      {searched&&!items.length&&<p className="muted">{c.empty}</p>}
      <details><summary>{c.useId}</summary><label className="field-label" htmlFor="wispr-id">{c.id}</label>
        <input id="wispr-id" className="line-input" value={meetingId} maxLength={200} onChange={e=>setMeetingId(e.target.value)} />
        <button className="quiet" type="button" disabled={busy||!meetingId.trim()} onClick={()=>void load(meetingId.trim())}>{c.load}</button>
      </details>
      <button className="quiet" type="button" disabled={busy} onClick={()=>void run(async signal=>{await request('/api/wispr/disconnect',{method:'POST',signal});if(!current(signal))return;setConnected(false);setItems([]);})}>{c.disconnect}</button>
    </>}
    {error&&<p className="notice" role="alert">{error}</p>}
  </section>;
}
