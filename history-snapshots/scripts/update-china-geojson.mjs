#!/usr/bin/env node
/**
 * Fetches official full-resolution China provincial GeoJSON from Alibaba DataV GeoAtlas
 * and saves it verbatim (zero downsampling) to src/data/chinaProvinces.geojson.
 *
 * Usage:
 *   npm run update-map
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../src/data/chinaProvinces.geojson');
const DATAV_URL = 'https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json';

function countVertices(coords) {
  if (!Array.isArray(coords) || coords.length === 0) return 0;
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') return 1;
  let total = 0;
  for (const child of coords) {
    total += countVertices(child);
  }
  return total;
}

async function main() {
  console.log(`正在从阿里 DataV GeoAtlas 获取官方高精度省级边界数据:\n  ${DATAV_URL}`);
  const res = await fetch(DATAV_URL, {
    headers: {
      'User-Agent': 'history-snapshots-map-updater/5.1',
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`下载失败: HTTP ${res.status} ${res.statusText}`);
  }

  const geojson = await res.json();
  if (geojson?.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
    throw new Error('返回的数据不是有效的 GeoJSON FeatureCollection');
  }

  // Verify MultiPolygon / Polygon coordinates are preserved without any simplification
  let totalVertices = 0;
  let polygonFeatures = 0;
  for (const feat of geojson.features) {
    const geom = feat?.geometry;
    if (!geom?.coordinates) continue;
    if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
      polygonFeatures += 1;
    }
    totalVertices += countVertices(geom.coordinates);
  }

  const serialized = JSON.stringify(geojson);
  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, serialized, 'utf-8');

  const sizeKb = (Buffer.byteLength(serialized, 'utf-8') / 1024).toFixed(1);
  console.log(
    `✔ 已原样写入高精度现代省界数据: ${OUTPUT_PATH}\n` +
      `  要素总数: ${geojson.features.length} (含面要素 ${polygonFeatures} 个)\n` +
      `  顶点总数: ${totalVertices.toLocaleString('en-US')} 个 (零抽稀/未简化)\n` +
      `  文件大小: ${sizeKb} KB`
  );
  console.log('提示: 若 dev server 正在运行，请刷新浏览器或重启 npm run dev；历史与现代模式现已共用此高精度海岸线。');
}

main().catch((err) => {
  console.error('✖ 更新地图数据失败:', err.message);
  process.exit(1);
});
