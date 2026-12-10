import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ACCENTS, resolvedMode, useUi } from '../theme';
import { locale, tr } from '../i18n';

/** Chart colours: the accent (black by day, milky cream at night) and tan from the admin palette. */
export const C = { ink: '#141414', tan: '#C9BBA5', grid: '#ECE4D6', axis: '#8A8378' };

function useColors() {
  const ui = useUi();
  const dark = resolvedMode(ui) === 'dark';
  const accent = ACCENTS.find(a => a.id === ui.accent) ?? ACCENTS[0];
  const c = dark
    ? { ink: accent.dark, tan: '#7D7263', grid: '#2E2B27', axis: '#8F877B', card: '#201E1B', line: '#3D3934', fg: '#F4EFE6' }
    : { ink: accent.light, tan: C.tan, grid: C.grid, axis: C.axis, card: '#FFFFFF', line: '#ECE4D6', fg: '#141414' };
  // Pages pass the light palette's black and tan by value; follow the theme for them.
  const pick = (color: string | undefined, i: number) => !color ? (i === 0 ? c.ink : c.tan) : color === C.ink ? c.ink : color === C.tan ? c.tan : color;
  const tip = {
    cursor: { fill: dark ? 'rgba(255,255,255,.05)' : 'rgba(20,20,20,.04)' },
    contentStyle: { borderRadius: 12, border: '1px solid ' + c.line, background: c.card, color: c.fg, boxShadow: '0 12px 30px -18px rgba(20,20,20,.4)', fontSize: 12 },
    labelStyle: { fontWeight: 700, color: c.fg },
    itemStyle: { color: c.fg },
  };
  const axis = { tick: { fill: c.axis, fontSize: 11 }, tickLine: false, axisLine: false } as const;
  return { c, pick, tip, axis };
}

export type Series = { key: string; name: string; color?: string };

/** Short tick labels for big numbers: 1 500 000 → 1,5 млн. */
export const compact = (v: number) => (Math.abs(v) >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace('.', ',') + tr(' млн') : Math.abs(v) >= 1e4 ? Math.round(v / 1e3) + tr(' тыс') : String(v));
const fmtTip = (v: unknown) => (typeof v === 'number' ? new Intl.NumberFormat(locale()).format(v) : String(v));


/** Grouped bars over a category axis (days, districts…). */
export function Bars<T extends Record<string, unknown>>({ data, x, series, height = 220, legend = true, stacked = false, yFmt }: { data: T[]; x: string; series: Series[]; height?: number; legend?: boolean; stacked?: boolean; yFmt?: (v: number) => string }) {
  const { c, pick, tip, axis } = useColors();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barGap={2} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey={x as string} {...axis} minTickGap={18} />
        <YAxis {...axis} allowDecimals={Boolean(yFmt)} width={64} tickFormatter={yFmt ?? compact} />
        <Tooltip {...tip} formatter={yFmt ? (v: unknown) => (typeof v === 'number' ? yFmt(v) : String(v)) : fmtTip} />
        {legend && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: c.axis }} />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={pick(s.color, i)} radius={stacked && i < series.length - 1 ? 0 : [4, 4, 0, 0]} maxBarSize={18} stackId={stacked ? 's' : undefined} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Lines over time. */
export function Lines<T extends Record<string, unknown>>({ data, x, series, height = 220 }: { data: T[]; x: string; series: Series[]; height?: number }) {
  const { c, pick, tip, axis } = useColors();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey={x as string} {...axis} minTickGap={18} />
        <YAxis {...axis} allowDecimals={false} width={64} tickFormatter={compact} />
        <Tooltip {...tip} formatter={fmtTip} cursor={{ stroke: c.grid }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: c.axis }} />
        {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={pick(s.color, i)} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
