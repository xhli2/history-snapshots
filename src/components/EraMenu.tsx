import Overview from './Overview';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {eras,remember,savedVisit,type Era,type Visit} from '../engine/eraVisit';
import './eraMenu.css';

export function EraMenu({era,pause,visit}:{era:Era;pause:()=>void;visit:()=>Visit}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [timeline,showTimeline]=useState(true);
  const [open,setOpen]=useState(false);
  const onPause=useRef(pause);
  useEffect(()=>{onPause.current=pause},[pause]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)onPause.current()};
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(()=>{if(open)dialog.current?.showModal()},[open]);
  useEffect(()=>{
    const depart=()=>{pause();remember(era,visit())};
    window.addEventListener('place-depart',depart);
    return ()=>window.removeEventListener('place-depart',depart);
  },[era,pause,visit]);
  const save=()=>{remember(era,visit());dialog.current?.close()};
  return <>
    {typeof window!=='undefined' && window.history.state?.placeReturn && createPortal(
      <button className="place-return" onClick={()=>history.back()}>← 返回原视角</button>,document.body)}
    <button className="era-toggle" aria-haspopup="dialog" onClick={()=>{pause();showTimeline(true);setOpen(true)}}>百年通览 ▾</button>
    {open && createPortal(<dialog className="era-menu" aria-labelledby={timeline?'overview-title':'era-title'} ref={dialog} onClose={()=>setOpen(false)}>
      <button onClick={()=>dialog.current?.close()}>返回地图</button>
      <button onClick={()=>showTimeline(!timeline)}>{timeline?'年代切换 · 继续上次':'百年通览'}</button>
      {timeline?<Overview initial={new URLSearchParams(visit().query).get('date')??''} leave={save}/>:<>
      <h2 id="era-title">选择年代</h2>
      {eras.map(row=>{
        const saved=savedVisit(row.id);

        return <section key={row.id} aria-current={row.id===era}>
          <div><strong>{row.years}</strong>　{row.title}<small>{row.detail}</small></div>
          {row.id===era?<span>当前</span>:<div className="era-links">
            {saved && <a href={saved.query+'&resume=1'} onClick={save}>继续 · {new URLSearchParams(saved.query).get('date')}</a>}
            <a href={row.start} onClick={save}>从头查看</a>
          </div>}
        </section>
      })}
      <p>清代分四段选录，战时专题仅收录部分节点。1898–1936 年和 1942 年 5 月专题结束后至 1945 年 7 月暂缺连续记录。</p>
      <small>切换时暂停播放。本标签页可继续上次的日期、缩放与图层。</small>
    </>}
    </dialog>,document.body)}
  </>
}
