// Explicit maintainer command. Requires an authenticated repository admin.
import {execFileSync} from 'node:child_process'
const repo = 'xhli2/history-snapshots'
const run = args=>execFileSync('gh',args,{encoding:'utf8'})
const meta = JSON.parse(run(['api','repos/'+repo]))
if (!meta.permissions?.admin) throw Error('需要仓库管理权限')
const topics = ['chinese-history','historical-maps','interactive-map','data-visualization','education','react','typescript','vite']
const args = ['repo','edit',repo]
if (!meta.description) args.push('--description','历史切片 · 1945–1951 中国历史互动地图。沿时间轴探索战役、政治与民生，跟随四场导览查看历史进程。')
if (!meta.homepage) args.push('--homepage','https://xhli2.github.io/history-snapshots/')
for (const topic of topics) if (!meta.topics.includes(topic)) args.push('--add-topic',topic)
if (args.length > 3) run(args)
console.log(run(['api','repos/'+repo,'--jq','{description,homepage,topics}']))
