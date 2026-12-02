import { LineChartOutlined } from '@ant-design/icons';
import { PERIOD_DESCRIPTION, type Granularity } from '../constants/dashboard.constants';
import type { BranchTrend, ReportQueryState } from '../model/dashboard.mapper';
import { CardStateBody, DashboardCard } from './dashboard-card';
import { BranchRevenueLineChart } from './lazy-dashboard-charts';

/**
 * Doanh thu thuần theo kỳ của từng chi nhánh (`branchSeries` của báo cáo doanh thu): mỗi chi nhánh một đường,
 * cùng khoảng và mức gom ngày/tháng/quý/năm với các biểu đồ khác. Trang chỉ mount khi có `report.revenue.view`.
 * Chi nhánh tính theo nơi xuất hàng của đơn, nên đổi kho ở Admin làm doanh thu chuyển theo.
 */
export function BranchRevenueTrendCard({
  granularity,
  state,
  trend,
}: {
  granularity: Granularity;
  state: ReportQueryState;
  trend: BranchTrend;
}) {
  const period = PERIOD_DESCRIPTION[granularity];
  return (
    <DashboardCard
      icon={<LineChartOutlined />}
      title="Doanh thu theo chi nhánh"
      description={`Doanh thu thuần từng chi nhánh theo kỳ · ${period}`}
    >
      <CardStateBody
        state={state}
        isEmpty={trend.lines.length === 0}
        emptyText={`Chưa có chi nhánh nào phát sinh doanh thu trong ${period}`}
        minHeight={300}
      >
        <BranchRevenueLineChart trend={trend} />
      </CardStateBody>
    </DashboardCard>
  );
}
