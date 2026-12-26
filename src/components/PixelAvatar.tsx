import React from 'react';
import type { PixelAvatarKey } from '../types/schema';

interface PixelAvatarProps {
  avatarId: PixelAvatarKey;
  size?: number;
  factionColor?: string;
}

const PIXEL_GRIDS: Record<PixelAvatarKey, { palette: Record<string, string>; rows: string[] }> = {
  mao: {
    palette: {
      '.': 'transparent',
      'B': '#1f2328',
      'S': '#f0c4a0',
      'D': '#d6a47e',
      'C': '#4a5568',
      'L': '#64748b',
      'R': '#c83e37',
      'E': '#1a1a1a',
    },
    rows: [
      '..BBBBBB..',
      '.BBBBBBBB.',
      '.BBSSSSBB.',
      '.BSESSESB.',
      '.BSSSSSSB.',
      '..SSSDSS..',
      '..CCRRCC..',
      '.CCLLLLCC.',
      '.CCCCCCCC.',
      '..CCCCCC..',
    ],
  },
  zhou: {
    palette: {
      '.': 'transparent',
      'B': '#181c20',
      'S': '#f2c8a4',
      'D': '#d6a47e',
      'C': '#334155',
      'W': '#e2e8f0',
      'E': '#1a1a1a',
    },
    rows: [
      '..BBBBBB..',
      '.BBBBBBBB.',
      '.BSSSSSSB.',
      '.BEESEEBB.',
      '.BSSSSSSB.',
      '..SSSDSS..',
      '..CCWWCC..',
      '.CCCCCCCC.',
      '.CCCCCCCC.',
      '..CCCCCC..',
    ],
  },
  chiang: {
    palette: {
      '.': 'transparent',
      'H': '#3d4c5c',
      'S': '#efc29e',
      'D': '#d19d77',
      'U': '#3b5978',
      'G': '#e6b84c',
      'E': '#1a1a1a',
    },
    rows: [
      '..HHHHHH..',
      '.SSSSSSSS.',
      '.SSESSESS.',
      '.SSSSSSSS.',
      '..SSEESS..',
      '..SSSDSS..',
      '..UUGGUU..',
      '.UUUUUUUU.',
      '.UUUUUUUU.',
      '..UUUUUU..',
    ],
  },
  liu_deng: {
    palette: {
      '.': 'transparent',
      'G': '#4d6b53',
      'R': '#c83e37',
      'S': '#efc29e',
      'U': '#556b58',
      'E': '#1a1a1a',
    },
    rows: [
      '..GGGGGG..',
      '.GGRRGGGG.',
      '.GGGGGGGG.',
      '.GSESSESG.',
      '.GSSSSSSG.',
      '..SSSSSS..',
      '..UUUUUU..',
      '.UUUUUUUU.',
      '.UUUUUUUU.',
      '..UUUUUU..',
    ],
  },
  star: {
    palette: {
      '.': 'transparent',
      'Y': '#e6b84c',
      'R': '#c83e37',
    },
    rows: [
      '....YY....',
      '....YY....',
      '...YYYY...',
      'YYYYYYYYYY',
      '.YYYYYYYY.',
      '..YYRRYY..',
      '..YYYYYY..',
      '.YY....YY.',
      'YY......YY',
      '..........',
    ],
  },
  scroll: {
    palette: {
      '.': 'transparent',
      'B': '#6d4c41',
      'P': '#f4ebd0',
      'T': '#8b7e65',
      'R': '#c83e37',
    },
    rows: [
      '.BBBBBBBB.',
      'BPPPPPPPPB',
      '.PTTTPTTP.',
      '.PPPPPPPP.',
      '.PTTTTTTP.',
      '.PPPPPRRP.',
      '.PTTTPPRP.',
      '.PPPPPPPP.',
      'BPPPPPPPPB',
      '.BBBBBBBB.',
    ],
  },
};

export const PixelAvatar: React.FC<PixelAvatarProps> = ({
  avatarId,
  size = 28,
  factionColor = '#252d36',
}) => {
  const def = PIXEL_GRIDS[avatarId] ?? PIXEL_GRIDS.star;
  const cols = def.rows[0].length;
  const rows = def.rows.length;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cols + 2} ${rows + 2}`}
      shapeRendering="crispEdges"
      style={{ display: 'block', flexShrink: 0 }}
      aria-label={avatarId}
    >
      <rect x={0} y={0} width={cols + 2} height={rows + 2} fill="#11161c" />
      <rect x={1} y={1} width={cols} height={rows} fill={factionColor} opacity={0.22} />
      {def.rows.map((row, y) =>
        row.split('').map((ch, x) => {
          const fill = def.palette[ch];
          if (!fill || fill === 'transparent') return null;
          return <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
};
