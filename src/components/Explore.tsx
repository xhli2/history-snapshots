import { useMemo, useEffect, useRef, useState } from 'react';
import { kinds, lookup, shareURL, type Destination } from '../engine/navigation';

export function Explore({current, navigate, pause}: {
  current: Destination; navigate: (dest: Destination) => void; pause: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [mode,setMode] = useState<'search'|'share'>('search');
  const [query,setQuery] = useState('');
  const [index,setIndex] = useState(0);
  const [message,setMessage] = useState('');
  const results = useMemo(()=>query ? lookup(query,current.date) : [],[query,current.date]);
  const [url,setUrl] = useState('');
  function open(next: typeof mode) {
    pause();
    setMode(next);
    if(next==='share') setUrl(shareURL(window.location.href,current));
    setMessage('');
    setQuery('');
    setIndex(0);
    dialog.current?.showModal();
    requestAnimationFrame(()=>input.current?.select());
  }
  useEffect(()=>{
    function shortcut(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || dialog.current?.open ||
          (e.target instanceof HTMLElement && e.target.matches('input,textarea,[contenteditable]'))) return;
      e.preventDefault();
      open('search');
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  });
  function select(dest: Destination) {
    dialog.current?.close();
    navigate(dest);
  }
  return <>
    <button className="pixel-btn" title="搜索（/）" onClick={()=>open('search')}>搜索</button>
    <button className="pixel-btn" onClick={()=>open('share')}>分享</button>
    <dialog className="explore" ref={dialog} onClose={()=>setQuery('')} aria-labelledby="explore-title">
      <div className="explore-head"><strong id="explore-title">{mode==='search' ? '搜索历史地图' : '分享当前时刻'}</strong>
        <button className="pixel-btn" onClick={()=>dialog.current?.close()}>关闭</button></div>
      {mode==='share' ? <>
        <p>{current.date} · {current.stop ? '导览第 '+current.stop+' 站 · 打开后暂停在本站' : (current.kind==='date' ? '时间轴' : kinds[current.kind])+' · 保留日期和所选对象'}。手动缩放和图层设置不随链接保存。</p>
        <input ref={input} readOnly aria-label="分享链接" value={url} onFocus={e=>e.target.select()} />
        <button className="pixel-btn active" onClick={async()=>{
          try { await navigator.clipboard.writeText(url); setMessage('链接已复制'); }
          catch { input.current?.select(); setMessage('链接已选中，请手动复制'); }
        }}>复制链接</button> <span role="status">{message}</span>
      </> : <>
        <input ref={input} aria-label="搜索历史地图" placeholder="事件、地点、人物、部队或日期" value={query}
          onChange={e=>{setQuery(e.target.value);setIndex(0);dialog.current?.querySelector('.matches')?.scrollTo(0,0);}}
          onKeyDown={e=>{
            if (e.nativeEvent.isComposing || !results.length) return;
            if (e.key==='Enter') select(results[index]);
            if (e.key==='ArrowDown' || e.key==='ArrowUp') {
              e.preventDefault();
              const next = (index + (e.key==='ArrowDown'?1:-1) + results.length)%results.length;
              setIndex(next);
              dialog.current?.querySelectorAll('.matches button')[next]?.scrollIntoView({block:'nearest'});
            }
          }}/>
        {!query.trim() ? <div className="examples">试试 {['淮海战役','北平','粟裕','刘邓大军','1949-10-01'].map(q=>
          <button key={q} className="pixel-btn" onClick={()=>{setQuery(q);input.current?.focus();}}>{q}</button>)}</div> :
          !results.length ? <p>没有匹配结果。可输入 1945-08-01 至 1951-11-01 之间的日期。</p> :
          <>
          <small role="status">{results.length} 项 · ↑↓ 选择，回车定位</small>
          <div className="matches">{results.map((r,i)=>
            <button key={r.kind+r.id} className={index===i?'chosen':''} onClick={()=>select(r)}>
              <span>{kinds[r.kind]}</span><b>{r.title}</b><small>{r.hint}</small>
            </button>)}</div></>}
      </>}
    </dialog>
  </>;
}
