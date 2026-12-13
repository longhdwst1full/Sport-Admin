import { ShopOutlined } from '@ant-design/icons';
import { AdminTable } from '@/foundation/table';
import {
  PERIOD_DESCRIPTION,
  REPORT_EXPORT_PATH,
  type Granularity,
} from '../constants/dashboard.constants';
import type {
  BranchPerformanceRow,
  BranchTrend,
  ReportQueryState,
  ReportRange,
} from '../model/dashboard.mapper';
import { CardStateBody, DashboardCard } from './dashboard-card';
import { BranchRevenueLineChart } from './lazy-dashboard-charts';
import { ReportExportButton } from './report-export-button';
import { BRANCH_REVENUE_COLUMNS, fillTableWidth } from './report-table-columns';

const BRANCH_TABLE_WIDTH = fillTableWidth(BRANCH_REVENUE_COLUMNS);

/**
 * Thẻ gộp "Chi nhánh" (owner 2026-12-08, thay hai thẻ "Doanh thu theo chi nhánh" + "Hiệu quả theo chi nhánh"):
 * trên là đường doanh thu theo kỳ của từng chi nhánh (`branchSeries`), dưới là bảng tổng kỳ (`byBranch`).
 * Bảng là chú giải của biểu đồ — chấm màu trùng màu đường — nên biểu đồ tắt chú giải riêng.
 * Cùng một báo cáo doanh thu; trang chỉ mount khi có `report.revenue.view`. Chi nhánh tính theo nơi xuất hàng.
 */
export function BranchPerformanceCard({
  granularity,
  range,
  state,
  trend,
  rows,
}: {
  granularity: Granularity;
  range: ReportRange;
  state: ReportQueryState;
  trend: BranchTrend;
  rows: BranchPerformanceRow[];
}) {
  const period = PERIOD_DESCRIPTION[granularity];
  return (
    <DashboardCard
      icon={<ShopOutlined />}
      title="Chi nhánh"
      description={`Doanh thu (chưa trừ hoàn tiền) theo kỳ và tổng kỳ của từng chi nhánh · ${period}`}
      extra={
        <ReportExportButton
          path={REPORT_EXPORT_PATH.revenueByBranch}
          params={{ ...range, granularity }}
          fallbackFilename="bao-cao-doanh-thu-chi-nhanh"
          label="Tải"
        />
      }
    >
      <CardStateBody
        state={state}
        isEmpty={rows.length === 0}
        emptyText={`Chưa có chi nhánh nào phát sinh doanh thu trong ${period}`}
        minHeight={300}
      >
        <div className="flex min-w-0 flex-col gap-4">
          {trend.lines.length > 0 && <BranchRevenueLineChart trend={trend} legend={false} />}
          <AdminTable<BranchPerformanceRow>
            rowKey="branchName"
            size="small"
            pagination={false}
            dataSource={rows}
            scroll={{ x: BRANCH_TABLE_WIDTH }}
            columns={BRANCH_REVENUE_COLUMNS}
          />
        </div>
      </CardStateBody>
    </DashboardCard>
  );
}
