/**
 * Geography study figures rendered as lightweight inline SVG / RN views so
 * they work offline on Android, iOS and Web without adding image assets.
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
  type ClimateMapRegion,
  type GeoFigure,
  type TerrainProfilePart,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useTheme, useThemedStyles } from '@/store/ui';

const FIGURE_INK = '#1F2D2A';
const FIGURE_SUB = '#4A5B56';
const FIG_SUB_LABEL = '#5C6B67';
const PASTEL = ['#A8D5BA', '#F4D58D', '#F2B5A7', '#A9CCE3', '#D7BDE2', '#A8D8D0', '#E6C9A8'];
const RAIN_COLOR = '#5B9BD5';
const TEMP_COLOR = '#E26D4A';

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
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width?: number;
  head?: number;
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
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <Polygon points={points} fill={color} />
    </G>
  );
}

function TerrainProfileGraph({ parts }: { parts: TerrainProfilePart[] }) {
  const { colors } = useTheme();
  const left = 14;
  const right = 306;
  const bottom = 124;
  const maxHeight = 88;
  const step = (right - left) / parts.length;
  const points = parts.map((part, i) => ({
    x: left + step * (i + 0.5),
    y: bottom - part.height * maxHeight,
    fill: PASTEL[i % PASTEL.length],
  }));
  let outline = `M ${left} ${bottom} L ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) outline += ` L ${points[i].x} ${points[i].y}`;
  outline += ` L ${right} ${bottom}`;

  return (
    <Svg viewBox="0 0 320 160" style={{ width: '100%', aspectRatio: 2 }}>
      <Line x1={left} y1={bottom} x2={right} y2={bottom} stroke={colors.line} strokeWidth={1} />
      {points.map((p, i) => {
        const prevX = i === 0 ? left : points[i - 1].x;
        const prevY = i === 0 ? bottom : points[i - 1].y;
        const nextX = i === points.length - 1 ? right : points[i + 1].x;
        const nextY = i === points.length - 1 ? bottom : points[i + 1].y;
        return (
          <G key={i}>
            <Polygon
              points={`${prevX},${bottom} ${prevX},${prevY} ${p.x},${p.y} ${p.x},${bottom}`}
              fill={p.fill}
              opacity={0.72}
            />
            <Polygon
              points={`${p.x},${bottom} ${p.x},${p.y} ${nextX},${nextY} ${nextX},${bottom}`}
              fill={p.fill}
              opacity={0.72}
            />
          </G>
        );
      })}
      <Path d={outline} fill="none" stroke="#2B6E65" strokeWidth={1.8} />
      {parts.map((part, i) => {
        const p = points[i];
        const below = part.height < 0.16;
        const y = below ? bottom + 16 : Math.max(12, p.y - 8);
        return (
          <G key={`label-${i}`}>
            <Circle cx={p.x} cy={p.y} r={2.6} fill="#2B6E65" />
            <SvgLabel x={p.x} y={y} size={8} fill={FIGURE_INK}>
              {part.label}
            </SvgLabel>
          </G>
        );
      })}
      <Line
        x1={left}
        y1={bottom}
        x2={left}
        y2={bottom - maxHeight}
        stroke={colors.chevron}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
      <SvgLabel x={left + 2} y={bottom - maxHeight + 4} size={6.5} anchor="start" fill={FIGURE_SUB} weight="600">
        高度
      </SvgLabel>
    </Svg>
  );
}

function ContourGraph() {
  const { colors } = useTheme();
  const panels = [
    { x: 8, y: 8, kind: 'peak' as const, title: '山頂（內高外低）' },
    { x: 164, y: 8, kind: 'basin' as const, title: '盆地（內低外高）' },
    { x: 8, y: 98, kind: 'ridge' as const, title: '山脊（向低處凸出）' },
    { x: 164, y: 98, kind: 'valley' as const, title: '河谷（向高處凸出）' },
  ];
  const w = 148;
  const h = 82;
  return (
    <Svg viewBox="0 0 320 190" style={{ width: '100%', aspectRatio: 320 / 190 }}>
      {panels.map((panel) => {
        const cx = panel.x + w / 2;
        const cy = panel.y + 49;
        return (
          <G key={panel.kind}>
            <Rect
              x={panel.x}
              y={panel.y}
              width={w}
              height={h}
              rx={12}
              fill={colors.cardAlt}
              stroke={colors.line}
              strokeWidth={1}
            />
            <SvgLabel x={panel.x + 9} y={panel.y + 16} size={8.2} anchor="start" fill={FIGURE_INK}>
              {panel.title}
            </SvgLabel>
            {panel.kind === 'peak' || panel.kind === 'basin' ? (
              <>
                {[52, 37, 22, 9].map((rx, idx) => (
                  <Ellipse
                    key={rx}
                    cx={cx}
                    cy={cy}
                    rx={rx}
                    ry={idx === 0 ? 22 : rx * 0.42}
                    fill="none"
                    stroke="#3B8278"
                    strokeWidth={1.3}
                  />
                ))}
                <SvgLabel x={cx} y={cy + 3} size={7.4} fill={FIGURE_SUB}>
                  {panel.kind === 'peak' ? '高' : '低'}
                </SvgLabel>
                <SvgLabel x={panel.x + w - 10} y={panel.y + h - 8} size={6.5} anchor="end" fill={FIGURE_SUB}>
                  {panel.kind === 'peak' ? '外低' : '外高'}
                </SvgLabel>
              </>
            ) : (
              <>
                {[0, 1, 2, 3].map((idx) => {
                  const offset = idx * 11;
                  const baseY = panel.y + 32 + offset;
                  const c = panel.kind === 'ridge' ? 17 : -17;
                  return (
                    <Path
                      key={idx}
                      d={`M ${panel.x + 20} ${baseY} Q ${cx} ${baseY + c} ${panel.x + w - 20} ${baseY}`}
                      fill="none"
                      stroke="#3B8278"
                      strokeWidth={1.3}
                    />
                  );
                })}
                <SvgLabel x={panel.x + 12} y={panel.y + 30} size={6.5} anchor="start" fill={FIGURE_SUB}>
                  高
                </SvgLabel>
                <SvgLabel x={panel.x + 12} y={panel.y + h - 8} size={6.5} anchor="start" fill={FIGURE_SUB}>
                  低
                </SvgLabel>
              </>
            )}
          </G>
        );
      })}
    </Svg>
  );
}

function WindBeltsGraph() {
  const { colors } = useTheme();
  const bands = [
    { y1: 18, y2: 37, label: '極地東風', fill: '#DCEBF7', dir: 'left' as const },
    { y1: 43, y2: 69, label: '西風', fill: '#E7F2E4', dir: 'right' as const },
    { y1: 78, y2: 95, label: '東北信風', fill: '#FBEFD3', dir: 'left' as const },
    { y1: 103, y2: 120, label: '東南信風', fill: '#FBEFD3', dir: 'left' as const },
    { y1: 129, y2: 157, label: '西風', fill: '#E7F2E4', dir: 'right' as const },
    { y1: 165, y2: 183, label: '極地東風', fill: '#DCEBF7', dir: 'left' as const },
  ];
  const pressure = [
    { y: 16, lat: '90°N', label: '極地高壓' },
    { y: 41, lat: '60°N', label: '副極地低壓' },
    { y: 74, lat: '30°N', label: '副熱帶高壓' },
    { y: 99, lat: '0°', label: '赤道低壓' },
    { y: 124, lat: '30°S', label: '副熱帶高壓' },
    { y: 162, lat: '60°S', label: '副極地低壓' },
    { y: 187, lat: '90°S', label: '極地高壓' },
  ];
  return (
    <Svg viewBox="0 0 340 200" style={{ width: '100%', aspectRatio: 340 / 200 }}>
      <Rect x={62} y={12} width={186} height={178} rx={9} fill={colors.cardAlt} stroke={colors.line} />
      {bands.map((band, i) => {
        const mid = (band.y1 + band.y2) / 2;
        return (
          <G key={i}>
            <Rect x={64} y={band.y1} width={182} height={band.y2 - band.y1} fill={band.fill} opacity={0.85} />
            <SvgLabel x={155} y={mid - 2} size={7.6} fill={FIGURE_INK}>
              {band.label}
            </SvgLabel>
            {band.dir === 'right' ? (
              <SvgArrow x1={106} y1={mid + 10} x2={204} y2={mid + 10} color="#4C6A64" width={1.6} head={5} />
            ) : (
              <SvgArrow x1={204} y1={mid + 10} x2={106} y2={mid + 10} color="#4C6A64" width={1.6} head={5} />
            )}
          </G>
        );
      })}
      <Rect x={64} y={95} width={182} height={5} fill="#F2B5A7" opacity={0.85} />
      {pressure.map((item) => (
        <G key={`${item.lat}-${item.label}`}>
          <Line x1={58} y1={item.y} x2={64} y2={item.y} stroke={colors.chevron} strokeWidth={1} />
          <Line x1={246} y1={item.y} x2={250} y2={item.y} stroke={colors.chevron} strokeWidth={1} />
          <SvgLabel x={54} y={item.y + 2.5} size={7} anchor="end" fill={FIGURE_SUB}>
            {item.lat}
          </SvgLabel>
          <SvgLabel x={253} y={item.y + 2.5} size={7} anchor="start" fill={FIGURE_INK}>
            {item.label}
          </SvgLabel>
        </G>
      ))}
      <Rect x={62} y={12} width={186} height={178} rx={9} fill="none" stroke={colors.line} strokeWidth={1.2} />
    </Svg>
  );
}

function MonsoonGraph({ variant }: { variant: 'taiwan' | 'south-asia' }) {
  const panels = [
    {
      x: 6,
      bg: '#FFF3E6',
      title: '夏季（西南季風）',
      arrowColor: TEMP_COLOR,
      dir: 'summer' as const,
      note: variant === 'taiwan' ? '高溫多雨' : '西南季風帶來大量降水',
    },
    {
      x: 162,
      bg: '#EAF4FB',
      title: '冬季（東北季風）',
      arrowColor: '#3D7EA6',
      dir: 'winter' as const,
      note: variant === 'taiwan' ? '北部迎風面濕冷有雨' : '東北季風較乾燥',
    },
  ];
  return (
    <Svg viewBox="0 0 320 180" style={{ width: '100%', aspectRatio: 320 / 180 }}>
      {panels.map((panel) => {
        const cx = panel.x + 76;
        return (
          <G key={panel.dir}>
            <Rect
              x={panel.x}
              y={6}
              width={152}
              height={168}
              rx={14}
              fill={panel.bg}
              stroke="rgba(31,45,42,0.12)"
              strokeWidth={1}
            />
            <SvgLabel x={cx} y={25} size={8.6} fill={FIGURE_INK}>
              {panel.title}
            </SvgLabel>
            {variant === 'taiwan' ? (
              <Ellipse cx={cx} cy={88} rx={23} ry={43} fill="#CFE6DB" stroke="#2B6E65" strokeWidth={1.3} />
            ) : (
              <Polygon
                points={`${cx - 28},72 ${cx + 20},66 ${cx + 12},122 ${cx - 6},130`}
                fill="#CFE6DB"
                stroke="#2B6E65"
                strokeWidth={1.3}
              />
            )}
            <SvgLabel x={cx} y={variant === 'taiwan' ? 91 : 99} size={7.2} fill="#2B6E65">
              {variant === 'taiwan' ? '臺灣' : '南亞'}
            </SvgLabel>
            {panel.dir === 'summer' ? (
              <SvgArrow
                x1={panel.x + 22}
                y1={132}
                x2={panel.x + 130}
                y2={48}
                color={panel.arrowColor}
                width={2.8}
                head={8}
              />
            ) : (
              <SvgArrow
                x1={panel.x + 130}
                y1={48}
                x2={panel.x + 22}
                y2={132}
                color={panel.arrowColor}
                width={2.8}
                head={8}
              />
            )}
            <SvgLabel x={cx} y={158} size={7.1} fill={FIGURE_SUB} weight="600">
              {panel.note}
            </SvgLabel>
          </G>
        );
      })}
    </Svg>
  );
}

function ClimateMapGraph({ regions }: { regions: ClimateMapRegion[] }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const legendMap = new Map<string, string>();
  for (const r of regions) if (!legendMap.has(r.label)) legendMap.set(r.label, r.color);
  return (
    <View testID="figure-climate-map">
      <Svg viewBox="0 0 320 190" style={{ width: '100%', aspectRatio: 320 / 190 }}>
        <Rect x={4} y={4} width={312} height={182} rx={16} fill={colors.cardAlt} stroke={colors.line} />
        {regions.map((region, idx) => {
          const x = 10 + region.x * 3;
          const y = 8 + region.y * 1.74;
          const w = region.w * 3;
          const h = region.h * 1.74;
          const cx = x + w / 2;
          const cy = y + h / 2;
          const small = w < 48 || h < 22;
          return (
            <G key={`${region.label}-${idx}`}>
              {region.shape === 'ellipse' ? (
                <Ellipse
                  cx={cx}
                  cy={cy}
                  rx={w / 2}
                  ry={h / 2}
                  fill={region.color}
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth={1.2}
                />
              ) : (
                <Rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={Math.min(10, h / 3)}
                  fill={region.color}
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth={1.2}
                />
              )}
              <SvgLabel x={cx} y={cy + 2.7} size={small ? 6.4 : 7.4} fill={FIGURE_INK}>
                {region.label}
              </SvgLabel>
            </G>
          );
        })}
      </Svg>
      <View style={styles.legendWrap}>
        {Array.from(legendMap.entries()).map(([label, color]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { backgroundColor: color }]} />
            <Text style={[styles.legendText, { color: colors.ink2 }]}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function MiniClimograph({ chart }: { chart: ClimateChartData }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const left = 18;
  const right = 118;
  const top = 10;
  const bottom = 70;
  const plotW = right - left;
  const plotH = bottom - top;
  const tempToY = (temp: number) => {
    const clamped = Math.min(40, Math.max(-30, temp));
    return top + ((40 - clamped) / 70) * plotH;
  };
  const rainToY = (rain: number) => {
    const clamped = Math.min(650, Math.max(0, rain));
    return bottom - (clamped / 650) * plotH;
  };
  const barW = (plotW / 12) * 0.6;
  const tempPoints = chart.temp
    .map((t, i) => `${left + (plotW / 12) * (i + 0.5)},${tempToY(t)}`)
    .join(' ');
  return (
    <View
      style={[styles.chartBox, { backgroundColor: colors.cardAlt, borderColor: colors.lineSoft }]}
      testID={`climate-chart-${chart.name}`}
    >
      <Text style={[styles.chartName, { color: colors.ink }]}>{chart.name}</Text>
      <Svg viewBox="0 0 124 92" style={{ width: '100%', aspectRatio: 124 / 92 }}>
        <Line x1={left} y1={top} x2={right} y2={top} stroke={colors.line} strokeWidth={0.8} />
        <Line x1={left} y1={tempToY(0)} x2={right} y2={tempToY(0)} stroke={colors.line} strokeWidth={0.8} strokeDasharray="3 3" />
        <Line x1={left} y1={bottom} x2={right} y2={bottom} stroke={colors.line} strokeWidth={1} />
        <Line x1={left} y1={top} x2={left} y2={bottom} stroke={colors.line} strokeWidth={1} />
        {chart.rain.map((rain, i) => {
          const y = rainToY(rain);
          const x = left + (plotW / 12) * (i + 0.5) - barW / 2;
          return (
            <Rect
              key={i}
              x={x}
              y={y}
              width={barW}
              height={Math.max(0.6, bottom - y)}
              rx={1}
              fill={RAIN_COLOR}
              opacity={0.65}
            />
          );
        })}
        <Polyline
          points={tempPoints}
          fill="none"
          stroke={TEMP_COLOR}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {chart.temp.map((temp, i) => (
          <Circle
            key={i}
            cx={left + (plotW / 12) * (i + 0.5)}
            cy={tempToY(temp)}
            r={1.25}
            fill={TEMP_COLOR}
          />
        ))}
        <SvgLabel x={left - 3} y={top + 2.5} size={5.8} anchor="end" fill={FIG_SUB_LABEL}>
          40
        </SvgLabel>
        <SvgLabel x={left - 3} y={tempToY(0) + 2} size={5.8} anchor="end" fill={FIG_SUB_LABEL}>
          0
        </SvgLabel>
        <SvgLabel x={left - 3} y={bottom} size={5.8} anchor="end" fill={FIG_SUB_LABEL}>
          -30
        </SvgLabel>
        <SvgLabel x={left + (plotW / 12) * 0.5} y={bottom + 10} size={5.8} fill={FIG_SUB_LABEL} weight="600">
          1
        </SvgLabel>
        <SvgLabel x={left + (plotW / 12) * 6.5} y={bottom + 10} size={5.8} fill={FIG_SUB_LABEL} weight="600">
          7
        </SvgLabel>
        <SvgLabel x={left + (plotW / 12) * 11.5} y={bottom + 10} size={5.8} fill={FIG_SUB_LABEL} weight="600">
          12月
        </SvgLabel>
      </Svg>
    </View>
  );
}

function ClimateChartGraph({ charts }: { charts: ClimateChartData[] }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View testID="figure-climate-chart">
      <View style={styles.chartLegendRow}>
        <View style={[styles.legendSwatch, { backgroundColor: RAIN_COLOR, opacity: 0.65 }]} />
        <Text style={[styles.chartLegendText, { color: colors.muted }]}>月降水量（0–650 mm）</Text>
        <View style={[styles.legendLine, { backgroundColor: TEMP_COLOR }]} />
        <Text style={[styles.chartLegendText, { color: colors.muted }]}>月均溫（−30–40°C）</Text>
      </View>
      <View style={styles.chartsGrid}>
        {charts.map((chart) => (
          <MiniClimograph key={chart.name} chart={chart} />
        ))}
      </View>
    </View>
  );
}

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
                <Text style={[styles.keyName, { color: colors.ink }]}>{rule.name}</Text>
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

const FIGURE_KIND_LABELS: Record<GeoFigure['kind'], string> = {
  'terrain-profile': '地形剖面',
  contour: '等高線判讀',
  'wind-belts': '氣壓風帶',
  monsoon: '季風示意',
  'climate-map': '氣候分布',
  'climate-chart': '氣候圖判讀',
  'climate-key': '氣候判別',
};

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
            <TerrainProfileGraph parts={figure.parts} />
            <View style={styles.terrainLegend}>
              {figure.parts.map((part, i) => (
                <View key={`${part.label}-${i}`} style={styles.terrainLegendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: PASTEL[i % PASTEL.length] }]} />
                  <Text style={[styles.legendText, { color: colors.ink2 }]}>
                    {part.label}
                    {part.sub ? `（${part.sub}）` : ''}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : figure.kind === 'contour' ? (
          <ContourGraph />
        ) : figure.kind === 'wind-belts' ? (
          <WindBeltsGraph />
        ) : figure.kind === 'monsoon' ? (
          <MonsoonGraph variant={figure.variant} />
        ) : figure.kind === 'climate-map' ? (
          <ClimateMapGraph regions={figure.regions} />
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
  caption: { fontSize: 12.5, lineHeight: 19, marginTop: 10 },
  notes: { gap: 5, marginTop: 8 },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  noteDot: { fontSize: 12, lineHeight: 17, fontWeight: '900' },
  noteText: { flex: 1, fontSize: 11.5, lineHeight: 18 },
  terrainLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 6 },
  terrainLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 10.5, fontWeight: '600' },
  chartsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chartBox: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 110,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingTop: 7,
    paddingBottom: 4,
  },
  chartName: { fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  chartLegendText: { fontSize: 10.5, marginRight: 8 },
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
