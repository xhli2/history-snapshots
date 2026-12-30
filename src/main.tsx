import {prepareVisit} from './engine/eraVisit';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

const era=new URLSearchParams(window.location.search).get('era');
prepareVisit(era==='1840'||era==='1937'?era:'1945');
const App=era==='1937'?React.lazy(()=>import('./components/Migration')):era==='1840'
  ? React.lazy(()=>import('./components/Coast1840')) : React.lazy(()=>import('./App'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <React.Suspense fallback={<div className="year-loading" role="status">正在载入当年史料与地图…</div>}>
        <App />
      </React.Suspense>
    </ErrorBoundary>
  </React.StrictMode>
);
