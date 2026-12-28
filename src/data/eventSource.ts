import type {HistoricalEvent} from '../types/schema';
import type {YearLoaders} from '../engine/yearStore';

// Offline verification uses the complete source. Vite's eventPacks plugin
// replaces this module with the catalog and dynamic imports in the browser.
const files=import.meta.glob<HistoricalEvent[]>('./events/**/*.json',{eager:true,import:'default'});
export const catalog=Object.values(files).flat();
export const loaders:YearLoaders={};
