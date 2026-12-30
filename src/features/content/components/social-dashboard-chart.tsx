import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMetric, SOCIAL_METRIC, socialMetricLabels, type MetricPoint, type SocialMetric } from '../model/social-dashboard';

/**
 * Một biểu đồ đường cho mọi chỉ số theo ngày (một trục). Nạp qua `React.lazy` để `recharts` không nằm trong
 * chunk của trang. Lưu ý: lượt xem lớn hơn tương tác nhiều lần thì các đường thích/bình luận sẽ nằm sát đáy;
 * số chính xác vẫn đọc được ở tooltip.
 */
const METRIC_COLORS: Record<SocialMetric, string> = {
  [SOCIAL_METRIC.VIEWS]: '#2a78d6',
  [SOCIAL_METRIC.REACH]: '#008300',
  [SOCIAL_METRIC.LIKES]: '#e87ba4',
  [SOCIAL_METRIC.COMMENTS]: '#eda100',
  [SOCIAL_METRIC.SHARES]: '#1baf7a',
  [SOCIAL_METRIC.POSTS]: '#eb6834',
};

const CHART_METRICS = Object.keys(METRIC_COLORS) as SocialMetric[];

const TOOLTIP_STYLE = { borderRadius: 12, borderColor: '#e2e8f0' } as const;

export function SocialMetricCharts({ data }: { data: MetricPoint[] }) {
  const totals = Object.fromEntries(
    CHART_METRICS.map((metric) => [metric, data.reduce((sum, point) => sum + (point[metric] ?? 0), 0)]),
  ) as Record<SocialMetric, number>;
  return (
    <figure className="m-0" aria-label="Các chỉ số theo ngày">
      <ResponsiveContainer width="100%" height={340}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="#f1f5f9" />
          <XAxis dataKey="label" fontSize={12} axisLine={false} tickLine={false} minTickGap={12} />
          <YAxis fontSize={12} axisLine={false} tickLine={false} allowDecimals={false} width={48} />
          <Tooltip
            cursor={{ stroke: '#cbd5e1', strokeDasharray: '4 4' }}
            formatter={(value, name) => [formatMetric(value == null ? null : Number(value)), name]}
            contentStyle={TOOLTIP_STYLE}
          />
          <Legend
            verticalAlign="top"
            align="left"
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingBottom: 12 }}
            formatter={(value, entry) => (
              <span className="mr-3 text-slate-600">
                {value}{' '}
                <strong className="text-slate-900">{formatMetric(totals[entry.dataKey as SocialMetric])}</strong>
              </span>
            )}
          />
          {CHART_METRICS.map((metric) => (
            <Line
              key={metric}
              type="monotoneX"
              dataKey={metric}
              name={socialMetricLabels[metric]}
              stroke={METRIC_COLORS[metric]}
              strokeWidth={2}
              // UX: chỉ chấm ngày có số > 0, tránh một hàng chấm dày ở đáy.
              dot={({ key, cx, cy, value }) =>
                Number(value) > 0 ? (
                  <circle key={key} cx={cx} cy={cy} r={4} fill={METRIC_COLORS[metric]} stroke="#fff" strokeWidth={2} />
                ) : (
                  <g key={key} />
                )
              }
              activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
              animationDuration={600}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
