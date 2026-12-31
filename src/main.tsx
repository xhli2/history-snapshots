import {prepareVisit} from './engine/eraVisit';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

try {
  const arrival=sessionStorage.getItem('place-arrival');
  sessionStorage.removeItem('place-arrival');
  if(arrival===location.search)history.replaceState({...history.state,placeReturn:true},'');
} catch { /* Storage is optional. */ }
const era=new URLSearchParams(window.location.search).get('era');
prepareVisit(era==='1840'||era==='1937'?era:'1945');
const overview=new URLSearchParams(location.search).get('overview');
const Overview=React.lazy(()=>import('./components/Overview'));
const App=era==='1937'?React.lazy(()=>import('./components/Migration')):era==='1840'
  ? React.lazy(()=>import('./components/Coast1840')) : React.lazy(()=>import('./App'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <React.Suspense fallback={<div className="year-loading" role="status">正在载入当年史料与地图…</div>}>
        {overview!==null?<main className="overview-page"><Overview initial={overview}/></main>:<App />}
      </React.Suspense>
    </ErrorBoundary>
  </React.StrictMode>
);
