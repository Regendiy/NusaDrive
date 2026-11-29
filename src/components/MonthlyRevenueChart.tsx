import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Booking } from '../types';
import { formatRupiah } from '../utils/clientPricing';
import {
  buildMonthlyRevenueSeries,
  formatCompactIdrAxis,
  type MonthlyRevenuePoint,
} from '../utils/revenueChart';
import type { ThemeMode } from '../utils/theme';

interface MonthlyRevenueChartProps {
  bookings: Booking[];
  loading: boolean;
  theme?: ThemeMode;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyRevenuePoint; dataKey: string; value: number }>;
}

function MonthlyTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 shadow-sm text-xs space-y-1">
      <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
        {point.label}
      </p>
      <p className="text-slate-600 dark:text-slate-300">
        Pendapatan Bulanan:{' '}
        <span className="font-mono font-bold text-blue-700 dark:text-blue-400 tabular-nums">
          {formatRupiah(point.revenue)}
        </span>
      </p>
      <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        Jumlah Transaksi Lunas: <strong className="text-slate-900 dark:text-white">{point.bookingCount}</strong>
      </p>
    </div>
  );
}

export function MonthlyRevenueChart({
  bookings,
  loading,
  theme = 'light',
}: MonthlyRevenueChartProps) {
  const [monthsCount, setMonthsCount] = useState<number>(6);
  const series = useMemo(() => buildMonthlyRevenueSeries(bookings, monthsCount), [bookings, monthsCount]);
  const isDark = theme === 'dark';

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickFill = isDark ? '#94a3b8' : '#64748b';
  const axisStroke = isDark ? '#334155' : '#cbd5e1';
  const barFill = isDark ? '#3b82f6' : '#2563eb';
  const lineStroke = isDark ? '#34d399' : '#059669';
  const activeDotStroke = isDark ? '#0f172a' : '#ffffff';

  const totalMonthlyRevenue = useMemo(
    () => series.reduce((acc, curr) => acc + curr.revenue, 0),
    [series]
  );
  const totalMonthlyCount = useMemo(
    () => series.reduce((acc, curr) => acc + curr.bookingCount, 0),
    [series]
  );

  return (
    <section
      aria-labelledby="monthly-revenue-chart-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2
            id="monthly-revenue-chart-heading"
            className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            Tren Pendapatan Bulanan &amp; Jumlah Transaksi
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Analisis multi-metrik kinerja sewa armada di Kota Batam
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
            {[6, 12].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonthsCount(m)}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  monthsCount === m
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m} Bulan
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400">Total Akumulasi Periode:</span>{' '}
          <strong className="font-mono text-sm text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(totalMonthlyRevenue)}
          </strong>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400">Total Transaksi Lunas:</span>{' '}
          <strong className="font-mono text-sm text-blue-700 dark:text-blue-400 tabular-nums">
            {totalMonthlyCount} Transaksi
          </strong>
        </div>
      </div>

      {loading ? (
        <div className="h-72 w-full rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
      ) : (
        <div className="h-72 w-full" data-testid="monthly-revenue-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tickFormatter={formatCompactIdrAxis}
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={76}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={36}
              />
              <Tooltip content={<MonthlyTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                formatter={(value) => <span className="text-slate-700 dark:text-slate-300 font-medium">{value}</span>}
              />
              <Bar
                yAxisId="right"
                dataKey="bookingCount"
                name="Jumlah Transaksi"
                fill={barFill}
                radius={[4, 4, 0, 0]}
                barSize={24}
                opacity={0.85}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="revenue"
                name="Pendapatan (Rp)"
                stroke={lineStroke}
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: lineStroke, strokeWidth: 0 }}
                activeDot={{ r: 6, fill: lineStroke, stroke: activeDotStroke, strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
