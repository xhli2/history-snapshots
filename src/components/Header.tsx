import React from 'react';
import { formatChineseDate } from '../engine/timelineEngine';
import type { ActiveHqState, PlaceNameMode } from '../types/schema';

interface HeaderProps {
  tools: React.ReactNode;
  currentDate: string;
  placeNameMode: PlaceNameMode;
  onChangePlaceNameMode: (mode: PlaceNameMode) => void;


  inspectorOpen: boolean;
  onToggleInspector: () => void;
  activeHqs?: ActiveHqState[];
  onSelectHqRegion?: (regionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  tools,
  currentDate,
  placeNameMode,
  onChangePlaceNameMode,


  inspectorOpen,
  onToggleInspector,
  activeHqs = [],
  onSelectHqRegion,
}) => {
  return (
    <header className="app-header">
      <div className="header-brand">
        <a className="brand-badge" href="?era=1937" title="战时迁移与国际通道">1937–42 ↗</a>
        <a className="brand-badge" href="?era=1840" title="切换至清代沿海、通商、机构、交通与产业金融专题">1840–97 ↗</a>
        <div className="header-title">历史切片 · 1945–1951</div>
      </div>

      <div className="header-center" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="date-label">推演日期</span>
        <span className="date-value">{formatChineseDate(currentDate)}</span>
        {activeHqs.length > 0 && (
          <div style={{ display: 'flex', gap: 5, marginLeft: 6 }}>
            {activeHqs.map((hq) => (
              <button
                key={hq.timeline.id}
                type="button"
                className="pixel-btn"
                onClick={() => onSelectHqRegion?.(hq.currentStage.regionId)}
                title={`${hq.timeline.name}｜${hq.currentStage.leaderLabel}${hq.currentStage.note ? '\n' + hq.currentStage.note : ''}`}
                style={{
                  fontSize: 10.5,
                  padding: '2px 7px',
                  borderColor: hq.timeline.factionId === 'cpc' ? 'rgba(200,62,55,0.65)' : 'rgba(91,142,196,0.65)',
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    marginRight: 4,
                    backgroundColor: hq.timeline.factionId === 'cpc' ? '#d94d45' : '#5b8ec4',
                  }}
                />
                {hq.timeline.shortLabel}：{hq.currentStage.locationLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="header-actions">
        {tools}
        <div className="segmented-toggle" role="group" aria-label="政区与地名口径切换">
          <button
            type="button"
            className={`pixel-btn ${placeNameMode === 'historical' ? 'active' : ''}`}
            onClick={() => onChangePlaceNameMode('historical')}
            title="按日期显示历史地名与有资料的部分政区示意线"
          >
            历史政区
          </button>
          <button
            type="button"
            className={`pixel-btn ${placeNameMode === 'modern' ? 'active' : ''}`}
            onClick={() => onChangePlaceNameMode('modern')}
            title="切换为现行省级政区边界与现代地名"
          >
            现代政区
          </button>
        </div>



        <button
          type="button"
          className={`pixel-btn ${inspectorOpen ? '' : 'active'}`}
          onClick={onToggleInspector}
          title={inspectorOpen ? '收起右侧面板放大地图' : '展开右侧面板'}
        >
          {inspectorOpen ? '◨ 收起' : '◧ 面板'}
        </button>
      </div>
    </header>
  );
};
