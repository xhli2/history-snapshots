// Run after npm run build, with Node 22+ and Chromium. No external page is opened.
import {preview} from 'vite'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename,resolve} from 'node:path'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

const chrome=process.env.CHROME_PATH || (process.platform==='win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome')
const server=await preview({preview:{host:'127.0.0.1',open:false,port:5199}})
const dir=mkdtempSync(join(tmpdir(),'history-bench-'))
const browser=spawn(chrome,['--headless=new','--no-first-run','--window-size=1280,850',
  '--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],{windowsHide:true,stdio:'ignore'})
let socket
try{
  await once(browser,'spawn')
  const file=join(dir,'DevToolsActivePort')
  for(let n=0;n<100 && !existsSync(file);n++)await wait(100)
  const port=readFileSync(file,'utf8').split(/\s/)[0]
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json')).json()
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  await once(socket,'open')
  let seq=0
  // Commands are awaited sequentially.
  function call(method,params){
    return new Promise((resolve,reject)=>{
      const id=++seq
      const timer=setTimeout(()=>reject(Error(method+' timeout')),10000)
      socket.onmessage=({data})=>{
        const msg=JSON.parse(data)
        if(msg.id!==id)return
        clearTimeout(timer)
        if(msg.error)reject(Error(msg.error.message))
        else resolve(msg.result)
      }
      socket.send(JSON.stringify({method,params,id}))
    })
  }
  async function js(expression){
    const res=await call('Runtime.evaluate',{expression,returnByValue:true})
    if(res.exceptionDetails)throw Error(res.exceptionDetails.exception.description)
    return res.result.value
  }
  async function ready(expression){
    for(let i=0;i<100;i++){
      if(await js(expression))return
      await wait(60)
    }
    throw Error(expression+' '+await js("JSON.stringify([location.search,document.querySelector('.scrubber-input')?.outerHTML,document.querySelector('.map-svg')?.classList,document.querySelector('dialog[open]')?.innerText])"))
  }
  const base=server.resolvedUrls.local[0]
  const go=async query=>{
    await call('Page.navigate',{url:base+query})
    await ready("!!document.querySelector('.version-help')")
  }
  const click=selector=>js("document.querySelector("+JSON.stringify(selector)+").click()")
  await go('?era=1840&date=1842-07')
  await ready("!!document.querySelector('footer .primary')")
  await click('footer .primary')
  await ready("!!document.querySelector('.hs-paper')")
  assert.ok(await js("location.search.includes('date=1842-08-29')"))
  await click('.hs-paper button:nth-child(2)')
  await ready("document.querySelector('.hs-paper button:nth-child(2)').getAttribute('aria-pressed')==='true'")
  await click('.hs-title button')
  await ready("!!document.querySelector('.hs-window>button')")
  await click('.hs-window>button')
  await click('.hs-actions button:last-child')
  await ready("!document.querySelector('.hs-window')")
  await go('?date=1949-09-30')
  await ready("!!document.querySelector('.timeline-controls button')")
  await click('.timeline-controls button')
  await ready("!!document.querySelector('.hs-hoist')")
  assert.equal(await js('location.search'),'?date=1949-10-01')
  await click('.hs-actions button:last-child')
  await ready("!document.querySelector('.hs-window') && document.querySelector('.scrubber-input').getAttribute('aria-valuetext')>'1949-10-01'")
  await go('?date=1949-10-01')
  await ready("!!document.querySelector('.hs-window>button')")
  assert.equal(await js("!!document.querySelector('.hs-frame')"),false)
  console.log('条约与升旗特写 · 自动停靠、切条款、收起、重开、继续与直达通过')
  const input="document.querySelector('.scrubber-input')"
  for(const date of ['1948-11-06','1948-11-22','1948-11-06']){
    await call('Page.navigate',{url:base+'?event=evt_1948_huaihai_stub&date='+date})
    await ready(input+"?.getAttribute('aria-valuetext')==='"+date+"' && !!document.querySelector('.stage-item')")
    const notes=await js("Array.from(document.querySelectorAll('.stage-evidence a'),a=>a.href)")
    assert.equal(notes.length,date==='1948-11-22'?1:0)
    assert.equal(await js("new URLSearchParams(location.search).get('event')"),'huaihai')
  }
  await wait(400)
  await js(`window.framesMs=[];window.measure=true;
    requestAnimationFrame(function tick(t){
      if(window.lastTime)framesMs.push(t-window.lastTime);
      window.lastTime=t;
      if(window.measure)requestAnimationFrame(tick)
    })`)
  const track=await js(input+'.getBoundingClientRect().toJSON()')
  for(const backwards of [true,false,true]){
    const {x,y,width,height}=await js(input+'.getBoundingClientRect().toJSON()')
    assert.deepEqual([x,width],[track.x,track.width],'切换焦点后滑轨偏移')
    const mouse=(type,t)=>call('Input.dispatchMouseEvent',{type,x:x+2+(width-4)*(backwards?1-t:t),
      y:y+height/2,button:'left',buttons:type==='mouseReleased'?0:1})
    await mouse('mousePressed',0)
    for(let i=1;i<=60;i++){await mouse('mouseMoved',i/60);await wait(12)}
    await mouse('mouseReleased',1)
    const date=backwards?'1945-08-01':'1951-11-01'
    await ready(input+".getAttribute('aria-valuetext')==='"+date+"' && location.search==='?date="+date+"' && !!document.querySelector('.map-svg')")
    await wait(350)
    assert.equal(await js(input+".getAttribute('aria-valuetext')"),date)
    assert.equal(await js("document.querySelector('.app-header')?.innerText.includes('"+date.split('-').map(Number).join('-').replace('-', '年').replace('-', '月')+"日')"),true)
    assert.equal(await js('location.search'),'?date='+date)
  }
  const frames=await js('window.measure=false;framesMs.sort((a,b)=>a-b)')
  assert.ok(frames.length>10)
  console.log('淮海旧链接、阶段出处解锁与回锁、三次跨年拖动通过。真实数据，含松手等待。')
  console.log('帧间隔 ms',frames.length,'帧，P95',frames[Math.ceil(.95*frames.length)-1].toFixed(1),
    '超过 50 ms',frames.filter(x=>x>50).length)
}finally{
  socket?.close()
  server.httpServer.close()
  if(browser.pid && browser.exitCode===null && !browser.signalCode){
    const exit=once(browser,'exit')
    browser.kill()
    await exit
  }
  assert.equal(dirname(resolve(dir)),resolve(tmpdir()))
  assert.match(basename(dir),/^history-bench-[a-zA-Z0-9]+$/)
  rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200})
}
