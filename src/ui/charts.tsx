import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Chart colours: black and tan from the admin palette. */
export const C = { ink: '#141414', tan: '#C9BBA5', grid: '#ECE4D6', axis: '#8A8378' };

export type Series = { key: string; name: string; color?: string };

/** Short tick labels for big numbers: 1 500 000 → 1,5 млн. */
export const compact = (v: number) => (Math.abs(v) >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace('.', ',') + ' млн' : Math.abs(v) >= 1e4 ? Math.round(v / 1e3) + ' тыс' : String(v));
const fmtTip = (v: unknown) => (typeof v === 'number' ? new Intl.NumberFormat('ru-RU').format(v) : String(v));

const axis = { tick: { fill: C.axis, fontSize: 11 }, tickLine: false, axisLine: false } as const;
const tip = {
  cursor: { fill: 'rgba(20,20,20,.04)' },
  contentStyle: { borderRadius: 12, border: '1px solid #ECE4D6', boxShadow: '0 12px 30px -18px rgba(20,20,20,.4)', fontSize: 12 },
  labelStyle: { fontWeight: 700, color: C.ink },
} as const;

/** Grouped bars over a category axis (days, districts…). */
export function Bars<T extends Record<string, unknown>>({ data, x, series, height = 220, legend = true, stacked = false }: { data: T[]; x: string; series: Series[]; height?: number; legend?: boolean; stacked?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barGap={2} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey={x as string} {...axis} minTickGap={18} />
        <YAxis {...axis} allowDecimals={false} width={64} tickFormatter={compact} />
        <Tooltip {...tip} formatter={fmtTip} />
        {legend && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: C.axis }} />}
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? (i === 0 ? C.ink : C.tan)} radius={stacked && i < series.length - 1 ? 0 : [4, 4, 0, 0]} maxBarSize={18} stackId={stacked ? 's' : undefined} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Lines over time. */
export function Lines<T extends Record<string, unknown>>({ data, x, series, height = 220 }: { data: T[]; x: string; series: Series[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey={x as string} {...axis} minTickGap={18} />
        <YAxis {...axis} allowDecimals={false} width={64} tickFormatter={compact} />
        <Tooltip {...tip} formatter={fmtTip} cursor={{ stroke: C.grid }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: C.axis }} />
        {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? (i === 0 ? C.ink : C.tan)} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
