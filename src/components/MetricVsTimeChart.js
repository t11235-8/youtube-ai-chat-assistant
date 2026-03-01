import { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export default function MetricVsTimeChart({ data, metricColumn }) {
  const [expanded, setExpanded] = useState(false);

  if (!data?.length || !metricColumn) return null;

  const chartContent = (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
        <XAxis
          dataKey="x"
          tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 10 }}
          axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
          tickLine={false}
          angle={-35}
          textAnchor="end"
          interval={0}
        />
        <YAxis
          tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={55}
          tickFormatter={(v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : v)}
        />
        <Tooltip
          contentStyle={{
            background: 'rgba(15,15,35,0.95)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            fontSize: '0.85rem',
          }}
          formatter={(v) => [v?.toLocaleString?.() ?? v, metricColumn]}
        />
        <Line
          type="monotone"
          dataKey={metricColumn}
          stroke="#818cf8"
          strokeWidth={2}
          dot={{ fill: '#6366f1', r: 3 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );

  const handleDownload = () => {
    const csv = [
      ['Date', metricColumn].join(','),
      ...data.map((d) => [d.x, d[metricColumn]].join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metric-vs-time-${metricColumn}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`metric-vs-time-chart ${expanded ? 'expanded' : ''}`}>
      <div className="metric-chart-inner">
        <p className="metric-chart-label">{metricColumn} vs Time</p>
        {chartContent}
        <div className="metric-chart-actions">
          <button type="button" onClick={() => setExpanded(!expanded)} className="chart-expand-btn">
            {expanded ? 'Shrink' : 'Enlarge'}
          </button>
          <button type="button" onClick={handleDownload} className="chart-download-btn">
            Download
          </button>
        </div>
      </div>
    </div>
  );
}
