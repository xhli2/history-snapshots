import {version} from '../../package.json';
import Overview from './Overview';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {eras,remember,savedVisit,type Era,type Visit} from '../engine/eraVisit';
import './eraMenu.css';

export function EraMenu({era,pause,visit,spotlight,hold}:{spotlight?:import('./Spotlight').SpotlightState;hold?:{enabled:boolean;change:(on:boolean)=>void};era:Era;pause:()=>void;visit:()=>Visit}){
  const help=useRef<HTMLDialogElement>(null);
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
    <button className="era-toggle version-help" aria-haspopup="dialog" onClick={()=>{pause();help.current?.showModal()}}>v{version} · 说明</button>
    {typeof document!=='undefined' && createPortal(<dialog ref={help} className="era-menu version-dialog" aria-label="版本与地图说明">
      <button onClick={()=>help.current?.close()}>关闭 ×</button>
      <h2>历史切片 · v{version}</h2>
      <p>1840–1897 清代四章、1937–1942 战时迁移与国际通道、1945–1951 历史主线。通过「百年通览」切换，灰色空档不推算历史状态。</p>
      {hold && <p><label><input type="checkbox" checked={hold.enabled} onChange={e=>hold.change(e.target.checked)}/> 重大节点停靠 · 仅选定节点</label></p>}
      {spotlight && <p><label><input type="checkbox" checked={spotlight.automatic} onChange={e=>spotlight.change(e.target.checked)}/> 自动弹出历史特写</label>　仅在播放停靠时弹出，手动跳转可点地图角标。</p>}
      {era==='1840'?<>
        <p>清代专题选取 1840–1850 年沿海通商与地方社会、1854–1869 年海关与船政、1873–1881 年交通通信、1890–1897 年产业金融节点，空档期未连续收录。主线覆盖 1945-08-01 至 1951-11-01。</p>
        <p>地图上方显示本阶段适用的图层。关闭图层保留右栏史料，切站后沿用选择。点选城市可回看截至当日的记录。</p>
        <p>时间轴用公历，年份等比例排列。黄点是节点，悬停可查看已解锁的标题。月、年级记录按期末显示。播放按站推进，可选择在重大节点停靠。</p>
        <p>香港岛用金色斜纹，租地用房屋图标。虚线圈表示开埠日期有异说。机构图标表示最近记录。</p>
        <p>↗ 打开外部资料，PDF 为文档。自然海陆和河流取自 Natural Earth，未复原历史岸线或完整国界。</p>
</>:era==='1937'?<>
        <p>工厂内迁、高校西迁和国际通道按站排列。点击昆明可分组查看当时已有的记录。虚线与红叉提示受阻，线路只示方向。</p>
        <p>站点间距不代表行程用时。只有年、月的记录按期末排序。可分别关闭三类图层。</p>
      </>:<>
        <p>主线从 1945-08-01 到 1951-11-01。城点、外围影响与历史政区分别记录。详细图例和来源见右栏「事件」中的地图说明。</p>
        <p>同期事件按明确的上下级关系归组。全国图突出主要行动，其他方向仍可查阅。点选事件可在当日切换焦点。</p>
      </>}
      <p>历史界线与线路仅作教学示意，留白表示资料不足或超出范围。↗ 表示外部资料。</p>
    </dialog>,document.body)}
    {open && createPortal(<dialog className="era-menu" aria-labelledby={timeline?'overview-title':'era-title'} ref={dialog} onClose={()=>setOpen(false)}>
      <button onClick={()=>dialog.current?.close()}>返回地图</button>
      <button onClick={()=>showTimeline(!timeline)}>{timeline?'年代切换 · 继续上次':'百年通览'}</button>
      {timeline?<Overview initial={new URLSearchParams(visit().query).get('date')??''} leave={save}/>:<>
      <h2 id="era-title">选择年代</h2>
      {eras.map(row=>{
        const saved=savedVisit(row.id);

        return <section key={row.id} aria-current={row.id===era}>
          <a className="era-title-link" href={row.start} onClick={save} title="从头查看"><strong>{row.years}</strong>　{row.title}<small>{row.detail}</small></a>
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
