import React from 'react';
import { formatChineseDate } from '../engine/timelineEngine';
import type { ActiveHqState, PlaceNameMode } from '../types/schema';

interface HeaderProps {
  tools: React.ReactNode;
  currentDate: string;
  placeNameMode: PlaceNameMode;
  onChangePlaceNameMode: (mode: PlaceNameMode) => void;
  showPatchPreview: boolean;
  onTogglePatchPreview: () => void;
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
  showPatchPreview,
  onTogglePatchPreview,
  inspectorOpen,
  onToggleInspector,
  activeHqs = [],
  onSelectHqRegion,
}) => {
  return (
    <header className="app-header">
      <div className="header-brand">
        <span className="brand-badge">1945–1951</span>
        <div className="header-title">历史切片 · 动态战略沙盘</div>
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
            title="切换为 历史示意 民国政区边界与历史地名"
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
          className={`pixel-btn ${showPatchPreview ? 'active' : ''}`}
          onClick={onTogglePatchPreview}
          title="预览当前日期生效的 JSON 补丁"
        >
          {showPatchPreview ? '☑' : '☐'} 补丁
        </button>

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
