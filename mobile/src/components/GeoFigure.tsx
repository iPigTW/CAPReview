/**
 * Geography study figures rendered as lightweight inline SVG / RN views so
 * they work offline on Android, iOS and Web without adding image assets.
 *
 * Map paths are generated offline from Natural Earth public-domain coastline,
 * terrain-region, river/lake and country data, then simplified into compact
 * SVG paths stored in curriculum.json.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { Card, Icon, type IconName } from '@/components/ui';
import {
  type ClimateChartData,
  type ClimateKeyRule,
  type ClimateMapData,
  type GeoFigure,
  type MapLabel,
  type MonsoonMapData,
  type TerrainMapData,
  type TerrainProfilePart,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useTheme, useThemedStyles } from '@/store/ui';

const FIGURE_INK = '#1F2D2A';
const FIGURE_SUB = '#4A5B56';
const FIG_SUB_LABEL = '#5C6B67';
const PASTEL = ['#A8D5BA', '#F4D58D', '#F2B5A7', '#A9CCE3', '#D7BDE2', '#A8D8D0', '#E6C9A8'];
const RAIN_COLOR = '#4F97D1';
const TEMP_COLOR = '#E26D4A';

// Map palette (paper-atlas style; readable in light and dark themes).
const MAP_OCEAN = '#E7F1F4';
const MAP_CONTEXT_LAND = '#EFECE2';
const MAP_CONTEXT_STROKE = '#D8D2C4';
const MAP_LAND = '#F8F5EB';
const MAP_MOUNTAIN = '#CE9A70';
const MAP_MOUNTAIN_STROKE = '#9C6D4A';
const MAP_PLATEAU = '#E5C891';
const MAP_PLATEAU_STROKE = '#B5945D';
const MAP_PLAIN = '#CFE5B9';
const MAP_PLAIN_STROKE = '#97B77F';
const MAP_BASIN = '#EBD7A1';
const MAP_BASIN_STROKE = '#B99A59';
const MAP_DESERT = '#F1DFA4';
const MAP_DESERT_STROKE = '#C2AE70';
const MAP_RIVER = '#4D94BC';
const MAP_LAKE = '#A8D4E7';
const MAP_OUTLINE = '#56736A';

type TerrainLegendKey = 'mountains' | 'plateaus' | 'plains' | 'basins' | 'deserts' | 'rivers';
const MAP_LEGEND: {
  key: TerrainLegendKey;
  label: string;
  color: string;
  stroke: string;
  hasFeature?: (map: TerrainMapData) => boolean;
}[] = [
  { key: 'mountains', label: '山地', color: MAP_MOUNTAIN, stroke: MAP_MOUNTAIN_STROKE },
  { key: 'plateaus', label: '高原', color: MAP_PLATEAU, stroke: MAP_PLATEAU_STROKE },
  { key: 'plains', label: '平原', color: MAP_PLAIN, stroke: MAP_PLAIN_STROKE },
  { key: 'basins', label: '盆地', color: MAP_BASIN, stroke: MAP_BASIN_STROKE },
  { key: 'deserts', label: '沙漠', color: MAP_DESERT, stroke: MAP_DESERT_STROKE },
  { key: 'rivers', label: '河湖', color: MAP_RIVER, stroke: MAP_LAKE, hasFeature: (m) => m.rivers.length > 0 || m.lakes.length > 0 },
];
const CHART_CARD_STYLES = StyleSheet.create({
  box: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E7DFD0',
    backgroundColor: '#FFFDF8',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 6,
  },
  name: { fontSize: 12.5, fontWeight: '800', textAlign: 'center', color: FIGURE_INK },
  stats: { fontSize: 10.5, fontWeight: '600', textAlign: 'center', marginTop: 2, color: FIGURE_SUB },
});

const FIGURE_KIND_LABELS: Record<GeoFigure['kind'], string> = {
  'terrain-profile': '地形圖解',
  contour: '等高線判讀',
  'wind-belts': '氣壓風帶',
  monsoon: '季風示意',
  'climate-map': '氣候分布',
  'climate-chart': '氣候圖判讀',
  'climate-key': '氣候判別',
};

function SvgLabel({
  x,
  y,
  children,
  size = 8,
  anchor = 'middle',
  fill = FIGURE_INK,
  weight = '700',
}: {
  x: number;
  y: number;
  children: React.ReactNode;
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  fill?: string;
  weight?: string;
}) {
  return (
    <SvgText x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={weight}>
      {children}
    </SvgText>
  );
}

function SvgArrow({
  x1,
  y1,
  x2,
  y2,
  color,
  width = 2.4,
  head = 7,
  opacity = 1,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width?: number;
  head?: number;
  opacity?: number;
}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const a1 = angle + Math.PI * 0.82;
  const a2 = angle - Math.PI * 0.82;
  const points = [
    `${x2},${y2}`,
    `${x2 + head * Math.cos(a1)},${y2 + head * Math.sin(a1)}`,
    `${x2 + head * Math.cos(a2)},${y2 + head * Math.sin(a2)}`,
  ].join(' ');
  return (
    <G opacity={opacity}>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <Polygon points={points} fill={color} />
    </G>
  );
}

function MapLabelText({ label }: { label: MapLabel }) {
  const anchor = label.anchor ?? 'middle';
  const fill =
    label.tone === 'water'
      ? '#2E6D8E'
      : label.tone === 'accent'
        ? '#B64E22'
        : label.tone === 'muted'
          ? '#5E6E68'
          : FIGURE_INK;
  const size = label.size ?? 7.5;
  const weight = label.tone === 'accent' || label.tone === 'water' ? '800' : '700';
  return (
    <G>
      <SvgText
        x={label.x}
        y={label.y}
        fontSize={size}
        textAnchor={anchor}
        fontWeight={weight}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2.5}
        strokeOpacity={0.88}
        strokeLinejoin="round"
      >
        {label.text}
      </SvgText>
      <SvgText x={label.x} y={label.y} fontSize={size} textAnchor={anchor} fontWeight={weight} fill={fill}>
        {label.text}
      </SvgText>
    </G>
  );
}

function PathBatch({
  paths,
  fill = 'none',
  stroke,
  strokeWidth = 0.5,
  opacity = 1,
}: {
  paths: string[];
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}) {
  return (
    <G opacity={opacity}>
      {paths.map((d, i) => (
        <Path
          key={i}
          d={d}
          fill={fill}
          stroke={stroke ?? 'none'}
          strokeWidth={stroke ? strokeWidth : 0}
          strokeLinejoin="round"
          fillRule="evenodd"
        />
      ))}
    </G>
  );
}

/* ------------------------------------------------------------------ */
/* Terrain map (real coastlines + terrain regions + rivers/labels)     */
/* ------------------------------------------------------------------ */

function TerrainMapGraph({ map }: { map: TerrainMapData }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View testID="figure-terrain-map">
      <Svg viewBox="0 0 320 190" style={{ width: '100%', aspectRatio: 320 / 190 }}>
        <Rect x={0} y={0} width={320} height={190} rx={12} fill={MAP_OCEAN} />
        <PathBatch paths={map.context} fill={MAP_CONTEXT_LAND} stroke={MAP_CONTEXT_STROKE} strokeWidth={0.4} />
        <PathBatch paths={map.land} fill={MAP_LAND} />
        <PathBatch paths={map.deserts} fill={MAP_DESERT} stroke={MAP_DESERT_STROKE} strokeWidth={0.35} />
        <PathBatch paths={map.plains} fill={MAP_PLAIN} stroke={MAP_PLAIN_STROKE} strokeWidth={0.35} />
        <PathBatch paths={map.plateaus} fill={MAP_PLATEAU} stroke={MAP_PLATEAU_STROKE} strokeWidth={0.35} />
        <PathBatch paths={map.basins} fill={MAP_BASIN} stroke={MAP_BASIN_STROKE} strokeWidth={0.35} />
        <PathBatch
          paths={map.mountains}
          fill={MAP_MOUNTAIN}
          stroke={MAP_MOUNTAIN_STROKE}
          strokeWidth={0.42}
          opacity={0.88}
        />
        <PathBatch paths={map.lakes} fill={MAP_LAKE} stroke={MAP_RIVER} strokeWidth={0.45} />
        <PathBatch paths={map.rivers} stroke={MAP_RIVER} strokeWidth={0.72} opacity={0.95} />
        <PathBatch paths={map.outlines} stroke={MAP_OUTLINE} strokeWidth={0.62} />
        <PathBatch paths={map.leaders ?? []} stroke="#6F8780" strokeWidth={0.6} opacity={0.85} />
        {map.labels.map((label, i) => (
          <MapLabelText key={`${label.text}-${i}`} label={label} />
        ))}
        <Rect x={0.5} y={0.5} width={319} height={189} rx={12} fill="none" stroke={colors.line} strokeWidth={1} />
      </Svg>
      <View style={styles.mapLegend}>
        {MAP_LEGEND.filter((item) =>
          item.hasFeature ? item.hasFeature(map) : map[item.key].length > 0,
        ).map((item) => (
          <View key={item.label} style={styles.legendItem}>
            <View style={[styles.mapSwatch, { backgroundColor: item.color, borderColor: item.stroke }]} />
            <Text style={[styles.legendText, { color: colors.ink2 }]}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Detailed terrain profile with elevation axis and numbered legend    */
/* ------------------------------------------------------------------ */

function niceElevationStep(max: number): number {
  const target = max / 4;
  for (const step of [100, 200, 500, 1000, 2000, 5000]) {
    if (step >= target) return step;
  }
  return 5000;
}

function TerrainProfileGraph({
  parts,
  elevationMax = 5000,
}: {
  parts: TerrainProfilePart[];
  elevationMax?: number;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const step = niceElevationStep(elevationMax);
  const scaleMax = Math.max(step, Math.ceil(elevationMax / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= scaleMax + 0.1; value += step) ticks.push(value);

  const left = 36;
  const right = 304;
  const top = 16;
  const bottom = 132;
  const plotH = bottom - top;
  const width = (right - left) / Math.max(1, parts.length - 1);
  const points = parts.map((part, i) => {
    const x = parts.length === 1 ? (left + right) / 2 : left + i * width;
    const elevationNorm = Math.min(1, Math.max(0, part.height)) * (elevationMax / scaleMax);
    const y = bottom - elevationNorm * plotH;
    return {
      x,
      y,
      fill: PASTEL[i % PASTEL.length],
    };
  });
  let outline = `M ${left} ${bottom} L ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) outline += ` L ${points[i].x} ${points[i].y}`;
  outline += ` L ${right} ${bottom}`;

  const yForTick = (value: number) => bottom - (value / scaleMax) * plotH;

  return (
    <View testID="figure-terrain-profile">
      <Svg viewBox="0 0 320 154" style={{ width: '100%', aspectRatio: 320 / 154 }}>
        {ticks.map((value) => (
          <G key={value}>
            <Line
              x1={left}
              y1={yForTick(value)}
              x2={right}
              y2={yForTick(value)}
              stroke={colors.line}
              strokeWidth={value === 0 ? 1 : 0.7}
              strokeDasharray={value === 0 ? undefined : '2.5 3'}
            />
            <SvgLabel x={left - 5} y={yForTick(value) + 2.2} size={6.2} anchor="end" fill={FIG_SUB_LABEL} weight="600">
              {value}
            </SvgLabel>
          </G>
        ))}
        <SvgLabel x={4} y={11} size={6.2} anchor="start" fill={FIG_SUB_LABEL} weight="700">
          高度（m）
        </SvgLabel>
        {points.map((p, i) => {
          const prev = i === 0 ? { x: left, y: bottom } : points[i - 1];
          const next = i === points.length - 1 ? { x: right, y: bottom } : points[i + 1];
          return (
            <G key={i}>
              <Polygon
                points={`${prev.x},${bottom} ${prev.x},${prev.y} ${p.x},${p.y} ${p.x},${bottom}`}
                fill={p.fill}
                opacity={0.72}
              />
              <Polygon
                points={`${p.x},${bottom} ${p.x},${p.y} ${next.x},${next.y} ${next.x},${bottom}`}
                fill={p.fill}
                opacity={0.72}
              />
            </G>
          );
        })}
        <Path d={outline} fill="none" stroke="#2B6E65" strokeWidth={1.8} strokeLinejoin="round" />
        <Line x1={left} y1={bottom} x2={right} y2={bottom} stroke="#7C948D" strokeWidth={1} />
        {points.map((p, i) => (
          <G key={`marker-${i}`}>
            <Circle cx={p.x} cy={p.y} r={7} fill="#2B6E65" stroke="#FFFFFF" strokeWidth={1.4} />
            <SvgLabel x={p.x} y={p.y + 2.5} size={6.8} fill="#FFFFFF" weight="800">
              {i + 1}
            </SvgLabel>
          </G>
        ))}
      </Svg>
      <View style={styles.terrainLegend}>
        {parts.map((part, i) => (
          <View key={`${part.label}-${i}`} style={styles.terrainLegendItem}>
            <View style={[styles.numberDot, { backgroundColor: PASTEL[i % PASTEL.length] }]}>
              <Text style={styles.numberDotText}>{i + 1}</Text>
            </View>
            <Text style={[styles.legendText, { color: colors.ink2 }]}>
              {part.label}
              {part.sub ? `（${part.sub}）` : ''}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Enhanced contour interpretation (5 panels, numbers, V shapes)       */
/* ------------------------------------------------------------------ */

function ContourGraph() {
  const panelFill = '#FBF9F3';
  const lineStroke = '#3B8278';
  const contours = '#2F6F66';
  return (
    <Svg viewBox="0 0 320 270" style={{ width: '100%', aspectRatio: 320 / 270 }}>
      {/* 1. Peak */}
      <G>
        <Rect x={8} y={8} width={148} height={88} rx={12} fill={panelFill} stroke="#E2DCCD" />
        <SvgLabel x={16} y={23} size={8.1} anchor="start">
          山頂（內高外低）
        </SvgLabel>
        {[50, 37, 24, 11].map((rx, idx) => (
          <Ellipse
            key={rx}
            cx={82}
            cy={58}
            rx={rx}
            ry={idx === 0 ? 22 : rx * 0.43}
            fill="none"
            stroke={lineStroke}
            strokeWidth={idx === 3 ? 1.8 : 1.25}
          />
        ))}
        <SvgLabel x={55} y={32} size={5.9} fill={contours} weight="700">100</SvgLabel>
        <SvgLabel x={67} y={39} size={5.9} fill={contours} weight="700">200</SvgLabel>
        <SvgLabel x={76} y={46} size={5.9} fill={contours} weight="700">300</SvgLabel>
        <Polygon points="82,50 89,62 75,62" fill={contours} />
        <SvgLabel x={82} y={74} size={6.4} fill={FIGURE_SUB}>山頂</SvgLabel>
        <SvgLabel x={146} y={87} size={6.1} anchor="end" fill={FIGURE_SUB}>外低</SvgLabel>
      </G>

      {/* 2. Basin */}
      <G>
        <Rect x={164} y={8} width={148} height={88} rx={12} fill={panelFill} stroke="#E2DCCD" />
        <SvgLabel x={172} y={23} size={8.1} anchor="start">
          盆地（內低外高）
        </SvgLabel>
        {[50, 37, 24, 11].map((rx, idx) => (
          <Ellipse
            key={rx}
            cx={238}
            cy={58}
            rx={rx}
            ry={idx === 0 ? 22 : rx * 0.43}
            fill="none"
            stroke={lineStroke}
            strokeWidth={idx === 3 ? 1.8 : 1.25}
          />
        ))}
        <SvgLabel x={209} y={32} size={5.9} fill={contours} weight="700">300</SvgLabel>
        <SvgLabel x={222} y={39} size={5.9} fill={contours} weight="700">200</SvgLabel>
        <SvgLabel x={232} y={46} size={5.9} fill={contours} weight="700">100</SvgLabel>
        <SvgLabel x={238} y={62} size={6.7} fill={FIGURE_SUB}>低</SvgLabel>
        <SvgLabel x={302} y={87} size={6.1} anchor="end" fill={FIGURE_SUB}>外高</SvgLabel>
      </G>

      {/* 3. Ridge */}
      <G>
        <Rect x={8} y={104} width={148} height={88} rx={12} fill={panelFill} stroke="#E2DCCD" />
        <SvgLabel x={16} y={119} size={8.1} anchor="start">
          山脊（向低處凸出）
        </SvgLabel>
        {[0, 1, 2, 3].map((idx) => {
          const baseY = 130 + idx * 11;
          const c = 11 + idx * 1.3;
          return (
            <Path
              key={idx}
              d={`M ${26} ${baseY} L 82 ${baseY + c} L 138 ${baseY}`}
              fill="none"
              stroke={lineStroke}
              strokeWidth={1.25}
              strokeLinejoin="round"
            />
          );
        })}
        <Line x1={82} y1={128} x2={82} y2={182} stroke={contours} strokeWidth={1} strokeDasharray="4 3" />
        <SvgLabel x={17} y={134} size={5.9} anchor="start" fill={FIGURE_SUB} weight="700">300</SvgLabel>
        <SvgLabel x={17} y={145} size={5.9} anchor="start" fill={FIGURE_SUB} weight="700">200</SvgLabel>
        <SvgLabel x={17} y={156} size={5.9} anchor="start" fill={FIGURE_SUB} weight="700">100</SvgLabel>
        <SvgLabel x={86} y={187} size={5.9} anchor="start" fill={contours} weight="700">山脊線</SvgLabel>
        <SvgLabel x={18} y={187} size={5.8} anchor="start" fill={FIGURE_SUB}>低</SvgLabel>
      </G>

      {/* 4. Valley */}
      <G>
        <Rect x={164} y={104} width={148} height={88} rx={12} fill={panelFill} stroke="#E2DCCD" />
        <SvgLabel x={172} y={119} size={8.1} anchor="start">
          河谷（向高處凸出）
        </SvgLabel>
        {[0, 1, 2, 3].map((idx) => {
          const baseY = 180 - idx * 12;
          const c = -13 - idx * 1.5;
          return (
            <Path
              key={idx}
              d={`M ${182} ${baseY} L 238 ${baseY + c} L 294 ${baseY}`}
              fill="none"
              stroke={lineStroke}
              strokeWidth={1.25}
              strokeLinejoin="round"
            />
          );
        })}
        <Path
          d="M 236 128 C 231 143 244 155 236 168 C 232 176 237 182 238 187"
          fill="none"
          stroke={MAP_RIVER}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <SvgArrow x1={232} y1={147} x2={240} y2={158} color={MAP_RIVER} width={1.2} head={4} />
        <SvgLabel x={246} y={135} size={5.8} anchor="start" fill={MAP_RIVER} weight="700">河流</SvgLabel>
        <SvgLabel x={172} y={136} size={5.9} anchor="start" fill={FIGURE_SUB} weight="700">高</SvgLabel>
        <SvgLabel x={172} y={184} size={5.9} anchor="start" fill={FIGURE_SUB} weight="700">低</SvgLabel>
      </G>

      {/* 5. Dense vs sparse */}
      <G>
        <Rect x={8} y={200} width={304} height={62} rx={12} fill={panelFill} stroke="#E2DCCD" />
        <SvgLabel x={18} y={216} size={8.1} anchor="start">
          等高線疏密：密陡疏緩
        </SvgLabel>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <Line
            key={`dense-${i}`}
            x1={24 + i * 6.5}
            y1={224}
            x2={24 + i * 6.5}
            y2={253}
            stroke={lineStroke}
            strokeWidth={1.1}
          />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <Line
            key={`sparse-${i}`}
            x1={192 + i * 19}
            y1={224}
            x2={192 + i * 19}
            y2={253}
            stroke={lineStroke}
            strokeWidth={1.1}
          />
        ))}
        <SvgLabel x={84} y={241} size={6.6} anchor="start" fill={FIGURE_INK} weight="800">
          密集＝陡坡
        </SvgLabel>
        <SvgLabel x={276} y={241} size={6.6} anchor="end" fill={FIGURE_INK} weight="800">
          稀疏＝緩坡
        </SvgLabel>
      </G>
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Global pressure & wind belts (with rising/sinking labels)           */
/* ------------------------------------------------------------------ */

function WindBeltsGraph() {
  const bands = [
    { y1: 26, y2: 42, label: '極地東風', fill: '#DCEBF7', dir: 'left' as const, x1: 208, y1a: 34, x2: 122, y2a: 42 },
    { y1: 58, y2: 78, label: '西風', fill: '#E7F2E4', dir: 'right' as const, x1: 113, y1a: 77, x2: 203, y2a: 61 },
    { y1: 96, y2: 115, label: '東北信風', fill: '#FBEFD3', dir: 'left' as const, x1: 203, y1a: 99, x2: 113, y2a: 112 },
    { y1: 127, y2: 145, label: '東南信風', fill: '#FBEFD3', dir: 'left' as const, x1: 203, y1a: 143, x2: 113, y2a: 130 },
    { y1: 156, y2: 178, label: '西風', fill: '#E7F2E4', dir: 'right' as const, x1: 113, y1a: 160, x2: 203, y2a: 175 },
    { y1: 195, y2: 211, label: '極地東風', fill: '#DCEBF7', dir: 'left' as const, x1: 208, y1a: 209, x2: 122, y2a: 196 },
  ];
  const pressure = [
    { y: 14, lat: '90°N', label: '極地高壓・下沉' },
    { y: 54, lat: '60°N', label: '副極地低壓・上升' },
    { y: 92, lat: '30°N', label: '副熱帶高壓・下沉' },
    { y: 120, lat: '0°', label: '赤道低壓・上升' },
    { y: 151, lat: '30°S', label: '副熱帶高壓・下沉' },
    { y: 191, lat: '60°S', label: '副極地低壓・上升' },
    { y: 219, lat: '90°S', label: '極地高壓・下沉' },
  ];
  return (
    <Svg viewBox="0 0 360 228" style={{ width: '100%', aspectRatio: 360 / 228 }}>
      <Rect x={68} y={10} width={176} height={208} rx={10} fill="#F8FBF9" stroke="#DDE7E2" />
      {bands.map((band, i) => {
        const mid = (band.y1 + band.y2) / 2;
        return (
          <G key={i}>
            <Rect x={70} y={band.y1} width={172} height={band.y2 - band.y1} fill={band.fill} opacity={0.9} />
            <SvgLabel x={156} y={mid - 4} size={7.5}>
              {band.label}
            </SvgLabel>
            {band.dir === 'right' ? (
              <SvgArrow x1={band.x1} y1={band.y1a} x2={band.x2} y2={band.y2a} color="#48665F" width={1.8} head={5.5} />
            ) : (
              <SvgArrow x1={band.x1} y1={band.y1a} x2={band.x2} y2={band.y2a} color="#48665F" width={1.8} head={5.5} />
            )}
          </G>
        );
      })}
      {/* pressure belts */}
      {pressure.map((item, idx) => (
        <G key={`${item.lat}-${item.label}`}>
          <Line x1={68} y1={item.y} x2={244} y2={item.y} stroke="#C9D8D2" strokeWidth={0.7} strokeDasharray="3 3" />
          {idx === 0 || idx === 2 || idx === 4 || idx === 6 ? (
            <SvgArrow x1={252} y1={item.y - 5} x2={252} y2={item.y + 5} color="#4F86A8" width={1.2} head={3.5} />
          ) : (
            <SvgArrow x1={252} y1={item.y + 5} x2={252} y2={item.y - 5} color="#C97956" width={1.2} head={3.5} />
          )}
          <SvgLabel x={62} y={item.y + 2.5} size={7} anchor="end" fill={FIGURE_SUB}>
            {item.lat}
          </SvgLabel>
          <SvgLabel x={260} y={item.y + 2.5} size={6.9} anchor="start" fill={FIGURE_INK}>
            {item.label}
          </SvgLabel>
        </G>
      ))}
      <Rect x={68} y={10} width={176} height={208} rx={10} fill="none" stroke="#C9D8D2" strokeWidth={1} />
      <SvgLabel x={78} y={226} size={6.2} anchor="start" fill={FIGURE_SUB} weight="600">
        箭頭：風向・藍色下沉／橘色上升（示意）
      </SvgLabel>
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Monsoon maps using actual land outlines                             */
/* ------------------------------------------------------------------ */

function MonsoonGraph({ variant, map }: { variant: 'taiwan' | 'south-asia'; map?: MonsoonMapData }) {
  const panels = [
    {
      x: 6,
      y: 6,
      bg: '#FFF4E8',
      title: '夏季（西南季風）',
      arrowColor: TEMP_COLOR,
      dir: 'summer' as const,
      note: variant === 'taiwan' ? '高溫多雨・西南季風' : '西南季風帶來大量降水',
    },
    {
      x: 162,
      y: 6,
      bg: '#EAF4FB',
      title: '冬季（東北季風）',
      arrowColor: '#3D7EA6',
      dir: 'winter' as const,
      note: variant === 'taiwan' ? '北部迎風面多雨・南部背風較乾' : '東北季風較乾燥',
    },
  ];
  const landPaths = map?.land ?? [];
  const labels = map?.labels ?? [];
  return (
    <Svg viewBox="0 0 320 196" style={{ width: '100%', aspectRatio: 320 / 196 }}>
      {panels.map((panel) => {
        const left = panel.x;
        const mapX = panel.x + 8;
        const mapY = panel.y + 34;
        const centerX = panel.x + 76;
        return (
          <G key={panel.dir}>
            <Rect
              x={panel.x}
              y={panel.y}
              width={152}
              height={184}
              rx={14}
              fill={panel.bg}
              stroke="rgba(31,45,42,0.12)"
              strokeWidth={1}
            />
            <SvgLabel x={centerX} y={25} size={8.6}>
              {panel.title}
            </SvgLabel>
            {/* Wind arrow behind the land so the island outline stays clear */}
            {panel.dir === 'summer' ? (
              <SvgArrow
                x1={left + 20}
                y1={162}
                x2={left + 134}
                y2={52}
                color={panel.arrowColor}
                width={2.6}
                head={8}
                opacity={0.8}
              />
            ) : (
              <SvgArrow
                x1={left + 134}
                y1={52}
                x2={left + 20}
                y2={162}
                color={panel.arrowColor}
                width={2.6}
                head={8}
                opacity={0.8}
              />
            )}
            <G transform={`translate(${mapX}, ${mapY})`}>
              <PathBatch paths={landPaths} fill="#CFE6DB" stroke="#2B6E65" strokeWidth={1.05} />
              {labels.map((label, i) => (
                <MapLabelText key={`${label.text}-${i}`} label={{ ...label, size: label.size ?? 8 }} />
              ))}
            </G>
            {/* Rain marks on windward side */}
            {panel.dir === 'summer' ? (
              <G opacity={0.85}>
                <Line x1={left + 32} y1={84} x2={left + 27} y2={92} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
                <Line x1={left + 42} y1={98} x2={left + 37} y2={106} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
                <Line x1={left + 118} y1={76} x2={left + 113} y2={84} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
              </G>
            ) : (
              <G opacity={0.85}>
                <Line x1={left + 108} y1={48} x2={left + 103} y2={56} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
                <Line x1={left + 120} y1={56} x2={left + 115} y2={64} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
                <Line x1={left + 132} y1={65} x2={left + 127} y2={73} stroke={MAP_RIVER} strokeWidth={1.4} strokeLinecap="round" />
              </G>
            )}
            <SvgLabel x={centerX} y={177} size={6.5} fill={FIGURE_SUB} weight="700">
              {panel.note}
            </SvgLabel>
          </G>
        );
      })}
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Detailed climate map                                                */
/* ------------------------------------------------------------------ */

function ClimateMapGraph({ map }: { map: ClimateMapData }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View testID="figure-climate-map">
      <Svg viewBox="0 0 320 190" style={{ width: '100%', aspectRatio: 320 / 190 }}>
        <Rect x={0} y={0} width={320} height={190} rx={12} fill={MAP_OCEAN} />
        <PathBatch paths={map.context} fill={MAP_CONTEXT_LAND} stroke={MAP_CONTEXT_STROKE} strokeWidth={0.35} />
        {map.zones.map((zone, zi) => (
          <PathBatch
            key={`${zone.label}-${zi}`}
            paths={zone.paths}
            fill={zone.color}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth={0.35}
            opacity={0.9}
          />
        ))}
        <PathBatch paths={map.outlines} stroke={MAP_OUTLINE} strokeWidth={0.58} />
        {map.lines.map((line, i) => (
          <Path
            key={i}
            d={line.d}
            fill="none"
            stroke={line.tone === 'accent' ? '#B64E22' : line.tone === 'river' ? MAP_RIVER : '#3E5B55'}
            strokeWidth={line.tone === 'accent' ? 1.2 : 0.8}
            strokeDasharray={line.dashed ? '4 3' : undefined}
            strokeLinecap="round"
          />
        ))}
        {map.labels.map((label, i) => (
          <MapLabelText key={`${label.text}-${i}`} label={label} />
        ))}
        <Rect x={0.5} y={0.5} width={319} height={189} rx={12} fill="none" stroke={colors.line} strokeWidth={1} />
      </Svg>
      <View style={styles.legendWrap}>
        {map.zones.map((zone, i) => (
          <View key={`${zone.label}-${i}`} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: zone.color }]} />
            <Text style={[styles.legendText, { color: colors.ink2 }]}>{zone.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Detailed climographs with axes, grid, monthly ticks and stats       */
/* ------------------------------------------------------------------ */

function MiniClimograph({ chart }: { chart: ClimateChartData }) {
  const left = 42;
  const right = 268;
  const top = 14;
  const bottom = 122;
  const plotW = right - left;
  const plotH = bottom - top;
  const tempToY = (temp: number) => {
    const clamped = Math.min(40, Math.max(-30, temp));
    return top + ((40 - clamped) / 70) * plotH;
  };
  const rainToY = (rain: number) => {
    const clamped = Math.min(600, Math.max(0, rain));
    return bottom - (clamped / 600) * plotH;
  };
  const barW = (plotW / 12) * 0.56;
  const tempPoints = chart.temp
    .map((t, i) => `${left + (plotW / 12) * (i + 0.5)},${tempToY(t)}`)
    .join(' ');
  const annualRain = Math.round(chart.rain.reduce((s, n) => s + n, 0));
  const annualRange = Math.round(Math.max(...chart.temp) - Math.min(...chart.temp));
  const tempTicks = [40, 20, 0, -20, -30];
  const rainTicks = [600, 400, 200, 0];

  return (
    <View style={CHART_CARD_STYLES.box} testID={`climate-chart-${chart.name}`}>
      <Text style={CHART_CARD_STYLES.name}>{chart.name}</Text>
      <Svg viewBox="0 0 300 154" style={{ width: '100%', aspectRatio: 300 / 154 }}>
        {tempTicks.map((t) => (
          <G key={`t-${t}`}>
            <Line
              x1={left}
              y1={tempToY(t)}
              x2={right}
              y2={tempToY(t)}
              stroke={t === 0 ? '#B8C4BF' : '#E3E9E5'}
              strokeWidth={t === 0 ? 0.9 : 0.6}
              strokeDasharray={t === 0 ? '3.5 2.5' : undefined}
            />
            <SvgLabel x={left - 4} y={tempToY(t) + 2.4} size={6.8} anchor="end" fill="#4A5B56" weight="700">
              {t}
            </SvgLabel>
          </G>
        ))}
        {rainTicks.map((r) => (
          <SvgLabel
            key={`r-${r}`}
            x={right + 4}
            y={rainToY(r) + 2.4}
            size={6.8}
            anchor="start"
            fill={MAP_RIVER}
            weight="700"
          >
            {r}
          </SvgLabel>
        ))}
        {[1, 4, 7, 10].map((m) => {
          const x = left + (plotW / 12) * (m - 0.5);
          return (
            <Line key={m} x1={x} y1={top} x2={x} y2={bottom} stroke="#E7ECE8" strokeWidth={0.6} />
          );
        })}
        <Line x1={left} y1={top} x2={left} y2={bottom} stroke="#8FA29C" strokeWidth={1} />
        <Line x1={left} y1={bottom} x2={right} y2={bottom} stroke="#8FA29C" strokeWidth={1} />
        {chart.rain.map((rain, i) => {
          const y = rainToY(rain);
          const x = left + (plotW / 12) * (i + 0.5) - barW / 2;
          return (
            <Rect
              key={i}
              x={x}
              y={y}
              width={barW}
              height={Math.max(0.5, bottom - y)}
              rx={1.4}
              fill={RAIN_COLOR}
              opacity={0.7}
            />
          );
        })}
        <Polyline
          points={tempPoints}
          fill="none"
          stroke={TEMP_COLOR}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {chart.temp.map((temp, i) => (
          <Circle
            key={i}
            cx={left + (plotW / 12) * (i + 0.5)}
            cy={tempToY(temp)}
            r={1.8}
            fill={TEMP_COLOR}
            stroke="#FFFDF8"
            strokeWidth={0.5}
          />
        ))}
        {[1, 4, 7, 10, 12].map((m) => (
          <SvgLabel
            key={m}
            x={left + (plotW / 12) * (m - 0.5)}
            y={bottom + 11}
            size={6.8}
            fill="#4A5B56"
            weight="600"
          >
            {m}月
          </SvgLabel>
        ))}
        <SvgLabel x={left - 4} y={9} size={6.4} anchor="end" fill={TEMP_COLOR} weight="800">
          °C
        </SvgLabel>
        <SvgLabel x={right + 4} y={9} size={6.4} anchor="start" fill={MAP_RIVER} weight="800">
          mm
        </SvgLabel>
      </Svg>
      <Text style={CHART_CARD_STYLES.stats}>
        年雨量 {annualRain} mm・年溫差 {annualRange}°C
      </Text>
    </View>
  );
}

function ClimateChartGraph({ charts }: { charts: ClimateChartData[] }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View testID="figure-climate-chart">
      <View style={[styles.chartLegendRow, { borderColor: colors.lineSoft }]}>
        <View style={styles.chartLegendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: RAIN_COLOR, opacity: 0.7 }]} />
          <Text style={[styles.chartLegendText, { color: colors.muted }]}>月降水量（右側刻度 0–600 mm）</Text>
        </View>
        <View style={styles.chartLegendItem}>
          <View style={[styles.legendLine, { backgroundColor: TEMP_COLOR }]} />
          <Text style={[styles.chartLegendText, { color: colors.muted }]}>月均溫折線（左側刻度 −30–40°C）</Text>
        </View>
      </View>
      <View style={styles.chartsGrid}>
        {charts.map((chart) => (
          <MiniClimograph key={chart.name} chart={chart} />
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Climate identification flow                                         */
/* ------------------------------------------------------------------ */

function ClimateKeyGraph({ rules }: { rules: ClimateKeyRule[] }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View testID="figure-climate-key">
      <View style={[styles.keyFlow, { backgroundColor: colors.brandSoft }]}>
        <Text style={[styles.keyFlowText, { color: colors.brand }]}>① 最冷月／最暖月均溫</Text>
        <Text style={[styles.keyFlowArrow, { color: colors.brand }]}>→</Text>
        <Text style={[styles.keyFlowText, { color: colors.brand }]}>② 年溫差與降水季節</Text>
        <Text style={[styles.keyFlowArrow, { color: colors.brand }]}>→</Text>
        <Text style={[styles.keyFlowText, { color: colors.brand }]}>③ 對照氣候類型</Text>
      </View>
      <View style={[styles.keyList, { borderColor: colors.lineSoft }]}>
        {rules.map((rule, idx) => (
          <View
            key={rule.name}
            style={[
              styles.keyRow,
              idx === rules.length - 1 ? null : { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
            ]}
            testID={`climate-key-${idx}`}
          >
            <View style={[styles.keySwatch, { backgroundColor: rule.color }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.keyHead}>
                <Text style={[styles.keyName, { color: colors.ink, width: 88 }]}>{rule.name}</Text>
                <Text style={[styles.keyCriteria, { color: colors.brand2, backgroundColor: colors.brandSoft }]}>
                  {rule.criteria}
                </Text>
              </View>
              <Text style={[styles.keyPattern, { color: colors.ink2 }]}>{rule.pattern}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function figureIcon(figure: GeoFigure): IconName {
  if (figure.kind === 'terrain-profile' || figure.kind === 'contour') return 'map-outline';
  if (figure.kind === 'climate-key') return 'git-branch-outline';
  if (figure.kind === 'climate-chart') return 'stats-chart-outline';
  return 'partly-sunny-outline';
}

export function GeoFigureCard({ figure }: { figure: GeoFigure }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Card style={styles.card} testID={`chapter-figure-${figure.id}`}>
      <View style={styles.head}>
        <View style={[styles.iconWrap, { backgroundColor: colors.brandSoft }]}>
          <Icon name={figureIcon(figure)} size={17} color={colors.brand} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: colors.ink }]}>{figure.title}</Text>
          <Text style={styles.kindBadge}>{FIGURE_KIND_LABELS[figure.kind]}</Text>
        </View>
      </View>
      <View style={[styles.canvas, { backgroundColor: colors.cardAlt, borderColor: colors.lineSoft }]}>
        {figure.kind === 'terrain-profile' ? (
          <>
            {figure.map ? (
              <>
                <Text style={[styles.canvasSubhead, { color: colors.muted }]}>地形分布圖</Text>
                <TerrainMapGraph map={figure.map} />
              </>
            ) : null}
            <Text
              style={[
                styles.canvasSubhead,
                { color: colors.muted },
                figure.map ? { marginTop: 11 } : null,
              ]}
            >
              地形剖面圖（依圖例編號對照）
            </Text>
            <TerrainProfileGraph parts={figure.parts} elevationMax={figure.elevationMax} />
          </>
        ) : figure.kind === 'contour' ? (
          <ContourGraph />
        ) : figure.kind === 'wind-belts' ? (
          <WindBeltsGraph />
        ) : figure.kind === 'monsoon' ? (
          <MonsoonGraph variant={figure.variant} map={figure.map} />
        ) : figure.kind === 'climate-map' ? (
          <ClimateMapGraph map={figure.map} />
        ) : figure.kind === 'climate-chart' ? (
          <ClimateChartGraph charts={figure.charts} />
        ) : (
          <ClimateKeyGraph rules={figure.rules} />
        )}
      </View>
      {figure.caption ? <Text style={[styles.caption, { color: colors.ink2 }]}>{figure.caption}</Text> : null}
      {figure.notes?.length ? (
        <View style={styles.notes}>
          {figure.notes.map((note, i) => (
            <View key={i} style={styles.noteRow}>
              <Text style={[styles.noteDot, { color: colors.brand3 }]}>•</Text>
              <Text style={[styles.noteText, { color: colors.muted }]}>{note}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { paddingVertical: 14, paddingHorizontal: 14, borderRadius: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.serif, fontSize: 14.5, fontWeight: '800', lineHeight: 20 },
  kindBadge: { fontSize: 10.5, fontWeight: '700', color: colors.muted, marginTop: 2 },
  canvas: {
    marginTop: 11,
    padding: 8,
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
  },
  canvasSubhead: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.2, marginBottom: 5, marginLeft: 2 },
  caption: { fontSize: 12.5, lineHeight: 19, marginTop: 10 },
  notes: { gap: 5, marginTop: 8 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  noteDot: { fontSize: 12, lineHeight: 17, fontWeight: '900' },
  noteText: { flex: 1, fontSize: 11.5, lineHeight: 18 },
  mapLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 7 },
  mapSwatch: { width: 11, height: 11, borderRadius: 3, borderWidth: 0.7 },
  terrainLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 7 },
  terrainLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  numberDot: { width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  numberDotText: { fontSize: 8, fontWeight: '900', color: FIGURE_INK },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 5,
    marginTop: 7,
    justifyContent: 'flex-start',
    paddingHorizontal: 2,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4, flexBasis: '31%' },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 10.5, fontWeight: '600' },
  chartsGrid: { gap: 9 },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 9,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  chartLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chartLegendText: { fontSize: 10.5 },
  legendLine: { width: 18, height: 3, borderRadius: 2 },
  keyFlow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  keyFlowText: { fontSize: 11, fontWeight: '800' },
  keyFlowArrow: { fontSize: 12, fontWeight: '900' },
  keyList: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  keyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 8, paddingHorizontal: 9 },
  keySwatch: { width: 8, borderRadius: 4, alignSelf: 'stretch' },
  keyHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  keyName: { fontSize: 12.5, fontWeight: '800' },
  keyCriteria: {
    fontSize: 10.5,
    fontWeight: '700',
    borderRadius: 999,
    overflow: 'hidden',
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  keyPattern: { fontSize: 11.5, lineHeight: 18, marginTop: 3 },
});
