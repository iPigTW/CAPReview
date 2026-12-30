/**
 * Renders an AI-generated structured diagram (`QuestionFigure`) with
 * react-native-svg. Uses a fixed light-paper palette so diagrams stay crisp
 * and readable in both light and dark themes.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import type {
  FigureColor,
  QuestionFigure as QuestionFigureData,
  QuestionFigureElement,
} from '@/lib/questionFigure';
import { useTheme, useThemedStyles } from '@/store/ui';
import { type ThemeColors } from '@/lib/theme';

const PAPER = '#FFFDF8';

const COLOR_HEX: Record<Exclude<FigureColor, 'none'>, string> = {
  ink: '#1F2D2A',
  muted: '#5D6E69',
  grid: '#D6E1DC',
  brand: '#164E4A',
  accent: '#E26B3F',
  blue: '#3F7FB5',
  green: '#2E8A59',
  red: '#D5483B',
  orange: '#E58A3A',
  yellow: '#C9971C',
  paper: PAPER,
};

function paint(color: FigureColor | undefined, fallback: FigureColor = 'ink'): string {
  const token = color ?? fallback;
  if (token === 'none') return 'none';
  return COLOR_HEX[token];
}

function strokeProps(el: {
  stroke?: FigureColor;
  strokeWidth?: number;
  dash?: boolean;
}) {
  const color = paint(el.stroke, 'ink');
  return {
    stroke: color,
    strokeWidth: el.strokeWidth ?? 1.8,
    strokeDasharray: el.dash ? '5 4' : undefined,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
}

function ArrowElement({
  el,
}: {
  el: Extract<QuestionFigureElement, { type: 'line' | 'arrow' }>;
}) {
  const color = paint(el.stroke, 'ink');
  const width = el.strokeWidth ?? 1.8;
  const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
  const head = Math.max(6, Math.min(13, width * 4.2));
  const a1 = angle + Math.PI * 0.82;
  const a2 = angle - Math.PI * 0.82;
  const points = [
    `${el.x2},${el.y2}`,
    `${el.x2 + head * Math.cos(a1)},${el.y2 + head * Math.sin(a1)}`,
    `${el.x2 + head * Math.cos(a2)},${el.y2 + head * Math.sin(a2)}`,
  ].join(' ');
  return (
    <G>
      <Line
        x1={el.x1}
        y1={el.y1}
        x2={el.x2}
        y2={el.y2}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={el.dash ? '5 4' : undefined}
        strokeLinecap="round"
      />
      <Polygon points={points} fill={color} />
    </G>
  );
}

function Element({ el }: { el: QuestionFigureElement }) {
  switch (el.type) {
    case 'line':
      return (
        <Line
          x1={el.x1}
          y1={el.y1}
          x2={el.x2}
          y2={el.y2}
          {...strokeProps(el)}
        />
      );
    case 'arrow':
      return <ArrowElement el={el} />;
    case 'polyline': {
      const points = el.points.map(([x, y]) => `${x},${y}`).join(' ');
      const common = {
        points,
        fill: paint(el.fill, 'none'),
        ...strokeProps(el),
      };
      return el.closed ? <Polygon {...common} /> : <Polyline {...common} />;
    }
    case 'rect':
      return (
        <Rect
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          rx={el.rx ?? 0}
          fill={paint(el.fill, 'none')}
          {...strokeProps(el)}
        />
      );
    case 'circle':
      return (
        <Circle
          cx={el.cx}
          cy={el.cy}
          r={el.r}
          fill={paint(el.fill, 'none')}
          {...strokeProps(el)}
        />
      );
    case 'text':
      return (
        <SvgText
          x={el.x}
          y={el.y}
          fontSize={el.size ?? 12}
          fill={paint(el.color, 'ink')}
          textAnchor={el.anchor ?? 'start'}
          fontWeight={el.bold ? '700' : '500'}
        >
          {el.text}
        </SvgText>
      );
    default:
      return null;
  }
}

export function QuestionFigure({ figure }: { figure: QuestionFigureData }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const label = figure.alt || figure.caption || '題目附圖';
  return (
    <View style={styles.wrap} testID="question-figure">
      <View
        style={[styles.canvas, { borderColor: colors.line }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      >
        <Svg
          viewBox={`0 0 ${figure.width} ${figure.height}`}
          style={{ width: '100%', aspectRatio: figure.width / figure.height }}
        >
          <Rect x={0} y={0} width={figure.width} height={figure.height} fill={PAPER} />
          {figure.elements.map((el, i) => (
            <Element key={i} el={el} />
          ))}
        </Svg>
      </View>
      {figure.caption ? <Text style={styles.caption}>{figure.caption}</Text> : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: { marginTop: 10, marginBottom: 2 },
    canvas: {
      width: '100%',
      borderRadius: 14,
      borderWidth: 1,
      backgroundColor: PAPER,
      overflow: 'hidden',
    },
    caption: {
      fontSize: 11.5,
      lineHeight: 17,
      color: colors.ink2,
      textAlign: 'center',
      marginTop: 5,
    },
  });
