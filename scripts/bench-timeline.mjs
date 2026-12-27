import {createServer} from 'vite'
import {performance} from 'node:perf_hooks'
import {createHash} from 'node:crypto'

const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true}})
try {
  const {dataset,TIMELINE_START}=await server.ssrLoadModule('/src/data/index.ts')
  const {computeWorldState}=await server.ssrLoadModule('/src/engine/timelineEngine.ts')
  const dates=['1947-05-15','1947-08-27','1948-10-15','1948-11-16','1948-12-12','1949-01-15','1949-04-21','1949-10-20']
  const frames=[...dates,...dates.slice().reverse()].flatMap(date=>[0,.25,.5,.9].map(frac=>[date,frac]))
  const start=process.argv.includes('--long-span')?'1840-01-01':TIMELINE_START
  console.log('基准起点',start,'，事件与采样日期不变')
  const compute=([date,frac])=>computeWorldState(date,dataset,start,undefined,frac)
  const hash=createHash('sha256')
  for(const frame of frames) hash.update(JSON.stringify(compute(frame)))
  const samples=[]
  for(let i=0;i<12;i++){
    for(const frame of frames){
      const t=performance.now()
      compute(frame)
      if(i>=2) samples.push(performance.now()-t)
    }
  }
  samples.sort((a,b)=>a-b)
  console.log('时间轴状态计算（不含界面绘制）',samples.length,'帧，中位数',samples[Math.floor(samples.length*.5)].toFixed(3),'ms，P95',samples[Math.floor(samples.length*.95)].toFixed(3),'ms')
  console.log('场景状态摘要',hash.digest('hex'))
} finally {
  await server.close()
}
