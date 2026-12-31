import {useState} from 'react';
import geography from '../data/northeastPhysical.json';

const study='https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web2476/site/attach/0/%E4%B8%AD%E5%9B%BD%E8%BE%B9%E7%96%86%E5%9C%B0%E7%90%86%EF%BC%88%E6%B5%B7%E7%96%86%EF%BC%89.pdf#page=103';
export const slices=[
  {date:'1840',title:'先认两条江',north:'清朝辖地',east:'清朝辖地',
    text:'从黑龙江上游顺流向东，找到乌苏里江自南汇入的位置。分别观察黑龙江北岸与乌苏里江以东的滨海地区。',
    source:'中国边疆地理 · 海疆（PDF）',url:study},
  {date:'1858-05-28',title:'《瑷珲条约》签署',north:'条约列归俄国',east:'条约列为共管',
    text:'沙俄迫使奕山签约，条约将黑龙江以北相关地区划归俄国，乌苏里江以东至海一带列为中俄共管。清廷当时未批准。这里展示条款，不推定当天完成交接。',
    source:'中国边疆地理 · 海疆（PDF）',url:study},
  {date:'1860-11-14',title:'中俄《北京条约》签署',north:'确认归俄',east:'条约划归俄国',
    text:'清政府承认《瑷珲条约》。原列为共管的乌苏里江以东地区划归俄国。注意东段界线还涉及兴凯湖及向南至图们江的陆路段。',
    source:'盐田档案 · 中俄北京条约',url:'https://www.yantian.gov.cn/ytdayszxxw/lsjt/content/post_11734550.html'},
  {date:'1861-06-28',title:'《中俄勘分东界约记》',north:'沿用条约约定',east:'东界勘分',
    text:'双方签订勘界约记并附道路记文。图们江口附近界牌的位置关系到出海通道。图中只提示河口方向，未将界牌推定为精确坐标。',
    source:'中国边疆地理 · 勘界约记（PDF）',url:study.replace('page=103','page=104')}
];
export function NortheastReview({day}:{day:string}){
  const latest=Math.max(0,slices.filter(s=>s.date<=day).length-1);
  const [review,setReview]=useState(false);
  const [chosen,setIndex]=useState(latest);
  const index=review?chosen:Math.min(chosen,latest);
  const visible=review?slices:slices.slice(0,latest+1);
  const step=slices[index];
  return <>
    <h2>东北东段 · 条约与勘界</h2>
    <nav><button onClick={()=>{setReview(!review);setIndex(review?latest:slices.length-1)}}>{review?'返回历史进程':'完整回顾'}</button>
    {visible.map((s,i)=><button key={s.date} aria-pressed={index===i} onClick={()=>setIndex(i)}>{s.date}</button>)}</nav>
    <p>{review?'完整回顾':'截至 '+day} · 当前节点 {step.date}</p>
    {index>0 && <div className="north-stages">
      <span>签署<strong>{slices[index===1?1:2].date}</strong></span>
      <span>效力<strong>{index===1?'当时未获批准':'前约获承认'}</strong></span>
      <span>勘界<strong>{index===3?'已有勘界约记':'暂无已核记录'}</strong></span>
      <span>实际交接<strong>逐地日期待核</strong></span>
    </div>}
    <svg viewBox="0 0 750 595" className="north-map" role="img" aria-label={'黑龙江北岸'+step.north+'，乌苏里江以东'+step.east}>
      <rect width="750" height="595" fill="#23465a"/>
      <defs><clipPath id="northExtent"><rect width="750" height="595"/></clipPath></defs>
      <g clipPath="url(#northExtent)">
      <path d={geography.land} fill="#ded1b7"/>
      <g fill="none" stroke="#337796" strokeWidth="3" strokeLinejoin="round">
        <path d={geography.amur} strokeWidth={index===1?5:3}/><path d={geography.ussuri} strokeWidth={index===2?5:3}/><path d={geography.songhua}/>
        <path d={geography.tumen} stroke="#337796" strokeWidth={index===3?5:3}/>
      </g>
      <g fontSize="20" fill="#20445d" textAnchor="middle" style={{paintOrder:'stroke',stroke:'#f5ecd8',strokeWidth:3}}>
        <text x="180" y="143">黑龙江</text><text x="305" y="323">松花江</text>
        <text x="378" y="415">乌苏里江</text><text x="270" y="549">图们江</text>
      </g>
      <g key={index} fontSize="20" fill="#fff5d6" textAnchor="middle">
        <path d="M360 113L327 193M579 402L493 449" fill="none" stroke="#633c26" strokeWidth="2" strokeDasharray="5 4"/>
        <rect x="266" y="60" width="188" height="53" rx="6" fill="#233c48"/>
        <text x="360" y="81">黑龙江北岸</text><text x="360" y="102" fill="#ffd483">{step.north}</text>
        <rect x="533" y="349" width="183" height="53" rx="6" fill="#233c48"/>
        <text x="624" y="370">乌苏里江以东</text><text x="624" y="391" fill="#ffd483">{step.east}</text>
      </g>
      </g>
      <rect width="750" height="595" fill="none" stroke="#829196" strokeWidth="3"/>
    </svg>
    <div aria-live="polite"><h3>{step.title}</h3><p>{step.text}</p></div>
    <a href={step.url} target="_blank" rel="noreferrer">{step.source} ↗</a>
    <p>关闭后保留原日期与镜头。加粗蓝线提示所读河流，现代水系仅供定位，虚线仅作引线。此处尚无可绘制的界线资料。未复原界址、驻防或逐地交接日期。</p>
  </>;
}
