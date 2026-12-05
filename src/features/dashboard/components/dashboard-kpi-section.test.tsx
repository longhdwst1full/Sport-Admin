// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KpiCard, ReportRange } from '../model/dashboard.mapper';
import { DashboardKpiSection } from './dashboard-kpi-section';

vi.mock('../constants/dashboard.constants', () => ({
  REPORT_EXPORT_PATH: { inventory: '/api/v1/admin/reports/inventory/export' },
}));

vi.mock('../model/dashboard.mapper', () => ({
  toKpiLinks: () => ({
    netRevenue: '/orders?orderStatus=COMPLETED',
    expectedRevenue: '/orders?orderStatus=DELIVERED',
    ordersToday: '/orders?placedFrom=2026-12-05',
    awaitingFulfillment: '/orders?statusGroup=AWAITING_SHIPMENT',
    inProgressRevenue: '/orders?status=IN_PROGRESS&placedFrom=2026-11-05',
  }),
}));

vi.mock('./report-export-button', () => ({
  ReportExportButton: ({ label }: { label: string }) => <button type="button">{label}</button>,
}));

const cards: KpiCard[] = [
  { key: 'netRevenue', label: 'Doanh thu thuần', period: '30 ngày gần nhất', value: '0 ₫', hint: '0 đơn hoàn tất', tone: 'brand', status: 'ready' },
  { key: 'expectedRevenue', label: 'Dự thu', period: '30 ngày gần nhất', value: '0 ₫', hint: '0 đơn đã giao', tone: 'violet', status: 'ready' },
  { key: 'inProgressRevenue', label: 'Đơn đang xử lý', period: '30 ngày gần nhất', value: '2.258.000 ₫', hint: 'Tiền hàng đơn đang xử lý', tone: 'blue', status: 'ready' },
  { key: 'shippingCollected', label: 'Phí ship đã thu', period: '30 ngày gần nhất', value: '0 ₫', hint: 'Phí vận chuyển đơn hoàn tất', tone: 'slate', status: 'ready' },
  { key: 'ordersToday', label: 'Đơn đặt hôm nay', period: 'Hôm nay', value: '0', hint: '14 đơn trong 30 ngày gần nhất', tone: 'blue', status: 'ready' },
  { key: 'awaitingFulfillment', label: 'Đơn đang chờ giao', period: 'Hiện tại', value: '3', hint: '4 đơn huỷ trong 30 ngày gần nhất', tone: 'amber', status: 'ready' },
];

const range: ReportRange = { from: '2026-11-05T00:00:00.000Z', to: '2026-12-05T00:00:00.000Z' };

describe('DashboardKpiSection', () => {
  afterEach(cleanup);

  it('renders the 6 KPI cards across 2 rows (4 financial + 2 operational)', () => {
    render(
      <MemoryRouter>
        <DashboardKpiSection cards={cards} range={range} canSeeInventory />
      </MemoryRouter>,
    );

    const primaryRow = screen.getByTestId('dashboard-kpi-row-primary');
    const secondaryRow = screen.getByTestId('dashboard-kpi-row-secondary');

    expect(primaryRow.className).toContain('lg:grid-cols-4');
    expect(primaryRow.className).not.toContain('2xl:grid-cols-7');
    expect(within(primaryRow).getAllByRole('article')).toHaveLength(4);
    expect(within(primaryRow).getByText('Doanh thu thuần')).toBeTruthy();
    expect(within(primaryRow).getByText('Phí ship đã thu')).toBeTruthy();

    expect(secondaryRow.className).toContain('lg:grid-cols-2');
    expect(within(secondaryRow).getAllByRole('article')).toHaveLength(2);
    expect(within(secondaryRow).getByText('Đơn đặt hôm nay')).toBeTruthy();
    expect(within(secondaryRow).getByText('Đơn đang chờ giao')).toBeTruthy();
    expect(screen.queryByText('Tồn dưới ngưỡng')).toBeNull();
    // Thẻ "Đơn đang xử lý" có liên kết "xem chi tiết" sang danh sách đơn đã lọc.
    expect(within(primaryRow).getByLabelText(/Đơn đang xử lý/)).toBeTruthy();
  });
});
