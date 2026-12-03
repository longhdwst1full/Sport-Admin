import {
  AlertOutlined,
  CarOutlined,
  DollarOutlined,
  SyncOutlined,
  FileDoneOutlined,
  ShoppingCartOutlined,
  TruckOutlined,
} from '@ant-design/icons';
import { useMemo, type ReactNode } from 'react';
import { REPORT_EXPORT_PATH } from '../constants/dashboard.constants';
import { toKpiLinks, type KpiCard, type KpiKey, type ReportRange } from '../model/dashboard.mapper';
import { DashboardStatCard } from './dashboard-stat-card';
import { ReportExportButton } from './report-export-button';

const KPI_ICONS: Record<KpiKey, ReactNode> = {
  netRevenue: <DollarOutlined />,
  expectedRevenue: <FileDoneOutlined />,
  inProgressRevenue: <SyncOutlined />,
  shippingCollected: <CarOutlined />,
  ordersToday: <ShoppingCartOutlined />,
  awaitingFulfillment: <TruckOutlined />,
  lowStock: <AlertOutlined />,
};

const EMPTY_PARAMS = {};

export function DashboardKpiSection({
  cards,
  range,
  canSeeInventory,
}: {
  cards: KpiCard[];
  range: ReportRange;
  canSeeInventory: boolean;
}) {
  // Link tính theo kỳ đang xem; `range.from` đổi thì link đổi, "hôm nay" chốt theo lúc range được tạo.
  const links = useMemo(() => toKpiLinks(range, new Date(range.to)), [range]);
  return (
    <section aria-labelledby="dashboard-summary-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="dashboard-summary-title" className="m-0 text-base font-semibold text-slate-900">
          Chỉ số chính
        </h2>
        {/* PERMISSION: báo cáo tồn có quyền riêng, không phụ thuộc quyền doanh thu. Báo cáo là danh
            sách CẦN NHẬP (chạm ngưỡng đặt lại), không phải toàn bộ tồn — nhãn nói đúng thứ sẽ tải. */}
        {canSeeInventory && (
          <ReportExportButton
            path={REPORT_EXPORT_PATH.inventory}
            params={EMPTY_PARAMS}
            fallbackFilename="bao-cao-ton-kho"
            label="Tải hàng cần nhập"
          />
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {cards.map(({ key, ...card }, index) => (
          <div
            key={key}
            className="dctd-card-enter"
            // Thẻ hiện lần lượt thay vì bật cùng lúc; đủ nhanh để không thành thời gian chờ.
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <DashboardStatCard {...card} icon={KPI_ICONS[key]} href={links[key]} />
          </div>
        ))}
      </div>
    </section>
  );
}
