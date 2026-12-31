// Test fixtures never enter src/data or the production bundle.
import {createServer} from 'vite'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'

const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
try {
  const {dataset,TIMELINE_START}=await server.ssrLoadModule('/src/data/index.ts')
  const {computeWorldState,addDays,daysBetween}=await server.ssrLoadModule('/src/engine/timelineEngine.ts')
  const {prepare}=await server.ssrLoadModule('/src/engine/chronology.ts')
  const start='1840-01-01',span=daysBetween(start,TIMELINE_START)
  const sizes=[0,1000,10000]
  const cases=sizes.map(n=>{
    const extra=Array.from({length:n},(_,i)=>{
      const date=addDays(start,Math.floor(i*span/n))
      const regionId=dataset.regions[i%dataset.regions.length].id
      return {id:'bench_'+i,date,type:'region_update',category:'campaign',title:'benchmark',summary:'',
        patches:{regionUpdates:[{regionId,troopsWanDelta:i%2?0.01:-0.01}]}}
    })
    const events=prepare([...extra,...dataset.events],(a,b)=>a.id.localeCompare(b.id))
    return {n,data:{...dataset,events}}
  })
  // Visit nonadjacent years in both directions. Compare the yearly cache with a fresh full replay.
  for(const {data,n} of cases){
    const reference={...data,events:[...data.events]}
    const dates=['1951-11-01','1840-01-01','1899-12-31','1900-01-01','1948-11-16','1949-01-01','1948-12-31']
    for(const date of [...dates,...dates.reverse()]){
      const actual=computeWorldState(date,data,start)
      const expected=computeWorldState(date,reference,start)
      assert.deepEqual(actual,expected,n+' 条额外事件，倒拖不一致 '+date)
    }
  }
  console.log('跨年往返与逐条重放一致')
  console.log('仅测状态计算。固定现有部队和地点，每个额外事件含一条城点变化。单位 ms')
  for(const day of ['1850-01-01','1948-11-16']){
    const samples=cases.map(()=>[])
    for(let i=0;i<132;i++){
      const date=addDays(day,(i%9)-4)
      for(let j=0;j<cases.length;j++){
        const k=(i+j)%cases.length
        const t=performance.now()
        const frame=computeWorldState(date,cases[k].data,start)
        const elapsed=performance.now()-t
        assert.equal(frame.date,date)
        if(i>=12) samples[k].push(elapsed)
      }
    }
    for(const [i,values] of samples.entries()){
      values.sort((a,b)=>a-b)
      const q=p=>values[Math.ceil(p*values.length)-1].toFixed(2)
      console.log(day,'额外事件',sizes[i],'中位数',q(.5),'P95',q(.95))
    }
  }
}finally{await server.close()}
