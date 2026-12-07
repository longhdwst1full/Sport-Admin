import { BranchPerformanceCard } from '../components/branch-performance-card';
import { DashboardHero } from '../components/dashboard-hero';
import { DashboardKpiSection } from '../components/dashboard-kpi-section';
import { JobHealthCard } from '../components/job-health-card';
import { OrderStatusCard } from '../components/order-status-card';
import { PendingOrdersCard } from '../components/pending-orders-card';
import { RevenueSeriesCard } from '../components/revenue-series-card';
import { TOP_CUSTOMER_COLUMNS, TOP_PRODUCT_COLUMNS } from '../components/report-table-columns';
import { TopRankingCard } from '../components/top-ranking-card';
import { PERIOD_DESCRIPTION, REPORT_EXPORT_PATH } from '../constants/dashboard.constants';
import { useDashboardReport } from '../hooks/use-dashboard-report';

export function DashboardPage() {
  const report = useDashboardReport();
  const { canSeeOperation, canSeeRevenue, canSeeInventory, canSeeOrders, canSeeSystem } =
    report.permissions;
  const { granularity, range, revenueState } = report;
  const period = PERIOD_DESCRIPTION[granularity];
  // Lỗi đã hiện ở thẻ doanh thu cùng nguồn; chỉ ẩn bảng chi nhánh khi chắc chắn không có dòng nào.
  const showBranchRevenue =
    canSeeRevenue &&
    !revenueState.isError &&
    (revenueState.isPending || report.branchRevenue.length > 0);

  return (
    <div className="dctd-page-enter space-y-6 pb-4">
      <DashboardHero
        displayName={report.displayName}
        scopeLabel={report.scopeLabel}
        granularity={granularity}
        onGranularityChange={report.setGranularity}
      />

      {/* Lỗi từng nguồn hiện ngay trên thẻ KPI và thẻ biểu đồ tương ứng, không dồn thành một banner. */}
      <DashboardKpiSection
        cards={report.kpiCards}
        range={range}
        canSeeInventory={canSeeInventory}
      />

      {/*
        Bố cục (owner 2026-12-08), từ việc cần làm ngay tới số liệu tham khảo:
        1. Vận hành: đơn chờ xác nhận + cơ cấu trạng thái đơn.
        2. Doanh thu theo kỳ + số đơn hoàn tất theo kỳ (cùng trục thời gian).
        3. Chi nhánh (biểu đồ + bảng gộp).
        4. Xếp hạng sản phẩm / khách hàng.
        5. Tác vụ nền (thông tin kỹ thuật) ở cuối.
        Hàng có bảng đặt chiều cao cố định trên màn rộng: thẻ cùng hàng bằng nhau, chỉ thân bảng cuộn.
      */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {canSeeOrders && (
          <div className="h-[420px] min-w-0 xl:col-span-8">
            <PendingOrdersCard />
          </div>
        )}
        <div className={canSeeOrders ? 'min-w-0 xl:col-span-4' : 'min-w-0 xl:col-span-12'}>
          <OrderStatusCard
            canSeeOperation={canSeeOperation}
            state={report.overviewState}
            slices={report.statusSlices}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <RevenueSeriesCard
            metric="amount"
            canSeeRevenue={canSeeRevenue}
            granularity={granularity}
            range={range}
            state={revenueState}
            series={report.revenueSeries}
          />
        </div>
        <div className="min-w-0 xl:col-span-4">
          <RevenueSeriesCard
            metric="orders"
            range={range}
            canSeeRevenue={canSeeRevenue}
            granularity={granularity}
            state={revenueState}
            series={report.revenueSeries}
          />
        </div>
      </div>

      {showBranchRevenue && (
        <div className="min-w-0">
          <BranchPerformanceCard
            granularity={granularity}
            range={range}
            state={revenueState}
            trend={report.branchTrend}
            rows={report.branchRows}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:auto-rows-[440px] xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <TopRankingCard
            title="Sản phẩm bán chạy"
            description={`Xếp theo số lượng bán trong đơn hoàn tất · ${period}`}
            canSeeRevenue={canSeeRevenue}
            range={range}
            state={report.topProductsState}
            rows={report.topProducts}
            rowKey="sku"
            columns={TOP_PRODUCT_COLUMNS}
            emptyText="Chưa có sản phẩm nào bán được trong đơn hoàn tất"
            exportPath={REPORT_EXPORT_PATH.topProducts}
            exportFilename="bao-cao-san-pham-ban-chay"
          />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <TopRankingCard
            title="Khách mua nhiều nhất"
            description={`Theo tổng giá trị đơn hoàn tất · ${period}`}
            canSeeRevenue={canSeeRevenue}
            range={range}
            state={report.topCustomersState}
            rows={report.topCustomers}
            rowKey="customerNo"
            columns={TOP_CUSTOMER_COLUMNS}
            emptyText="Chưa có khách nào hoàn tất đơn trong khoảng này"
            exportPath={REPORT_EXPORT_PATH.topCustomers}
            exportFilename="bao-cao-khach-mua-nhieu"
          />
        </div>
      </div>

      {/* UX (owner 2026-12-07): Tác vụ nền là thông tin vận hành, để gần cuối trang thay vì chen giữa số liệu kinh doanh. */}
      {canSeeSystem && (
        <div className="h-[380px] min-w-0">
          <JobHealthCard />
        </div>
      )}
    </div>
  );
}
