// Local, generated reading copies. Never use these as runtime input.
import {mkdirSync, writeFileSync, readFileSync, readdirSync} from 'node:fs'
import {createServer} from 'vite'
const root = 'history-local'
const dir = root + '/generated'
const terms = process.argv.slice(2)
if (terms[0] === '--save') {
  const [, title, source, keywords, summary] = terms
  if (!title || !keywords || !summary || !/^https?:$/.test(new URL(source).protocol)) {
    throw Error('请提供标题、网页地址、检索词和查证摘要')
  }
  const folder = root+'/research'
  mkdirSync(folder,{recursive:true})
  const stamp = new Date().toISOString()
  const file = folder+'/'+stamp.replace(/[:.]/g,'-')+'.md'
  writeFileSync(file,['# '+title,'','保存时间 '+stamp,'检索词 '+keywords,'出处 '+source,'',summary,''].join('\n'),{flag:'wx'})
  console.log(file)
} else if (terms.length) {
  mkdirSync(root,{recursive:true})
  let hits = 0
  const search = path => {
    for (const entry of readdirSync(path, {withFileTypes:true})) {
      const file = path+'/'+entry.name
      if (entry.isDirectory()) search(file)
      if (file === root+'/INDEX.md' || file === dir+'/README.md' || !entry.isFile() || !/\.(md|txt)$/i.test(file)) continue
      const data = readFileSync(file,'utf8')
      if (terms.every(t=>data.toLowerCase().includes(t.toLowerCase()))) {
        const lines = data.split('\n')
        console.log(file, lines[0])
        console.log((lines.slice(1).find(line=>terms.some(t=>line.toLowerCase().includes(t.toLowerCase()))) || lines.filter(Boolean).at(-1)).slice(0,180))
        hits++
      }
    }
  }
  search(root)
  console.log('匹配', hits, '份文档')
} else {
  const server = await createServer({server:{middlewareMode:true,watch:null,hmr:false},configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
  try {
    const {dataset} = await server.ssrLoadModule('/src/data/index.ts')
    const {lifeEntries,politicalSteps} = await server.ssrLoadModule('/src/engine/life.ts')
    const names = new Map(dataset.regions.map(r=>[r.id,r.historicalShortName]))
    const index = ['# 本地历史资料','生成目录由 npm run history 更新。个人笔记请放在同级 notes 目录。','']
    mkdirSync(root+'/notes',{recursive:true})
    function add(folder,id,title,lines) {
      const file = folder+'/'+id+'.md'
      mkdirSync(dir+'/'+folder,{recursive:true})
      writeFileSync(dir+'/'+file,['# '+title,'',...lines,''].join('\n'))
      index.push('- ['+title+']('+file+')')
    }
    for (const e of [...dataset.events].sort((a,b)=>a.date.localeCompare(b.date))) {
      const sources = (e.sources??[]).map(s=>'- '+[s.title,s.author,s.note,s.url].filter(Boolean).join(' · '))
      add('事件/'+e.date.slice(0,4),e.id,e.date+' '+e.title,[
        [e.category,e.id,e.endDate && '截至 '+e.endDate,e.confidence].filter(Boolean).join(' · '),
        (e.regionIds??[]).map(id=>names.get(id)??id).join('、'),'',e.summary,'','## 阶段',
        ...(e.childStages??[]).map(s=>'- '+[s.date,s.endDate,s.title,s.summary,s.id].filter(Boolean).join(' · ')),
        '','## 出处与待核内容',e.confidenceNote??'',...(sources.length?sources:['暂未录入来源'])])
    }
    for (const item of [...politicalSteps,...lifeEntries])
      add(item.kind?'政治':'交通民生',item.date,item.date+' '+item.title,[names.get(item.region),item.text,'',item.source])
    for (const m of JSON.parse(readFileSync('src/data/routeEvidence.json','utf8')))
      add('行军',m.date+'-'+m.unitId,m.date+' '+m.label,[dataset.units.find(u=>u.id===m.unitId)?.shortLabel,m.unitId,m.source,m.url])
    writeFileSync(dir+'/README.md',index.join('\n')+'\n')
    const nav = ['# 本地史料库','','[项目事件和出处](generated/README.md) · [个人笔记](notes/)','','## 联网查证笔记','']
    mkdirSync(root+'/research',{recursive:true})
    for (const file of readdirSync(root+'/research').filter(f=>f.endsWith('.md')).sort()) {
      const title = readFileSync(root+'/research/'+file,'utf8').split('\n')[0].replace(/^# /,'')
      nav.push('- ['+title+'](research/'+encodeURIComponent(file)+')')
    }
    writeFileSync(root+'/INDEX.md',nav.join('\n')+'\n')
    console.log(dir, index.length-3, '份资料')
  } finally { await server.close() }
}