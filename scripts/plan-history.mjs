// Planning material only. Never import this catalogue into the map.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
const plan=read('CONTENT-PLAN.md')
const catalog=read('EVENT-CATALOG.md')
const periods=new Map(),ids=new Set(),rows=[]
const styles=new Set(plan.split('表现 | 优先复用或补建')[1].split('**节奏与遮挡**')[0].split('\n').filter(l=>l.includes(' | ') && !l.startsWith(' | ')).map(l=>l.split(' | ')[0]))
let batch
for(const line of catalog.split('\n')){
  const heading=/^## ([QR]\d+) (\d{4})–(\d{4}) (.+)$/.exec(line)
  if(heading){
    const [,id,start,end,name]=heading
    assert.ok(!periods.has(id) && start<=end,line)
    batch=id
    periods.set(id,{start:+start,end:+end,name})
  }
  if(!line.includes(' | ') || line.startsWith('编号 '))continue
  const cells=line.split(' | ')
  assert.ok(cells.length===8 && cells.every(c=>c.trim()),line)
  const [id,years,theme,style,status]=cells
  assert.ok(/^[QR]\d+-\d{2}$/.test(id) && id.split('-')[0]===batch && !ids.has(id),id)
  ids.add(id)
  assert.match(years,/^\d{4}(–\d{4})?$/)
  const [from,to=from]=years.split('–').map(Number)
  const p=periods.get(batch)
  assert.ok(from>=1840 && from<=to && to<=1951 && from<=p.end && to>=p.start,id)
  assert.ok(['军事','政治','经济','社会'].includes(theme) && styles.has(style) && ['样板','扩展','待建'].includes(status),line)
  rows.push({batch,from,to,cells})
}
assert.equal(periods.size,13)
for(let year=1840;year<=1951;year++){
  assert.ok([...periods.values()].some(p=>p.start<=year && year<=p.end),'分期缺口 '+year)
  assert.ok(rows.some(r=>r.from<=year && year<=r.to),'无查证选题 '+year)
}
for(const key of periods.keys())assert.ok(rows.some(r=>r.batch===key),key)
for(const style of styles)assert.ok(rows.some(r=>r.cells[3]===style),style)
const qing=rows.filter(r=>r.batch.startsWith('Q')).length
assert.ok(plan.includes('晚清 '+qing+' 项、后续 '+(rows.length-qing)+' 项'),'请更新方案中的选题数')
for(const id of plan.match(/[QR]\d+-\d{2}/g)??[])assert.ok(ids.has(id),id)
console.log(periods.size+' 批，'+rows.length+' 项，晚清 '+qing+' 项，'+styles.size+' 种表现。年份覆盖指选题，不判定史实或上线。')
if(!process.argv.includes('--check')){
  const dir=new URL('../history-local/generated/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const options=(i,label)=>'<select aria-label="'+label+'"><option value="">全部'+label+'</option>'+
    [...new Set(rows.map(r=>i===0?r.batch:r.cells[i]))].map(v=>'<option value="'+v+'">'+esc(i===0?v+' '+periods.get(v).name:v)+'</option>').join('')+'</select>'
  const table=rows.map(({batch,from,to,cells})=>'<tr data-batch="'+batch+'" data-from="'+from+'" data-to="'+to+'">'+cells.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('\n')
  writeFileSync(new URL('content-plan.html',dir),`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<title>历史切片 · 百年选题目录</title>
<style>
body{background:#111c25;color:#ece7db;font:15px/1.65 system-ui;margin:0 3vw 3rem}
h1{font:600 28px Georgia,serif;color:#ffcf7a;margin:28px 0 6px}p{color:#bbcddc;margin:0 0 12px}
form{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:14px 0}
select,input,button{background:#20323f;border:1px solid #577486;color:#e7f1f5;border-radius:5px;padding:9px}
input[type=number]{width:90px}button{cursor:pointer}output{color:#fac577}
table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
th{background:#263a49;color:#bbdce8;position:sticky;top:0}td,th{padding:10px;border-bottom:1px solid #304554}
td:nth-child(-n+5){white-space:nowrap}td:first-child{color:#90cfe1}td:nth-child(6){font-weight:bold;width:17%}
td:last-child{width:32%;color:#c1d1dc}tr:hover{background:#223644}a{color:#96ccdf}
</style><h1>1840–1951　百年选题目录</h1>
<p>建设计划 · 年份表示查证范围，地点只供检索。样板指已有代表场景，扩展指局部可复用，待建指需要新专题。<a href="../../docs/CONTENT-PLAN.md">查阅规范</a></p>
<form><input type="search" aria-label="关键词" placeholder="搜地名、事件或材料"><input type="number" aria-label="查证年份" min="1840" max="1951" placeholder="年份">
${options(0,'批次')}${options(2,'主线')}${options(3,'表现')}${options(4,'进度')}<button type="reset">重置</button><output aria-live="polite"></output></form>
<table><thead><tr>${catalog.split('\n').find(l=>l.startsWith('编号 |')).split(' | ').map(v=>'<th>'+esc(v)+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table>
<script>
const form=document.querySelector('form'),[search,year,batch,theme,style,status]=form.elements
function update(){
 let count=0
 for(const tr of document.querySelectorAll('tbody tr')){
   const show=search.value.trim().toLowerCase().split(/\\s+/).every(q=>tr.textContent.toLowerCase().includes(q)) &&
    (!year.value || +year.value>=+tr.dataset.from && +year.value<=+tr.dataset.to) &&
    (!batch.value || batch.value===tr.dataset.batch) &&
    [theme,style,status].every((s,i)=>!s.value || tr.cells[i+2].textContent===s.value)
   tr.hidden=!show
   if(show)count++
 }
 document.querySelector('output').value=count+' / ${rows.length} 项'
}
form.oninput=update
form.onsubmit=e=>e.preventDefault()
form.onreset=()=>setTimeout(update)
update()
</script></html>`)
  console.log('history-local/generated/content-plan.html')
}
