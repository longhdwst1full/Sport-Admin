import { orderStatusPresentation } from '@/features/order-status';
import { OrderStatusGroup, type OrderStatus } from '@/generated/api/orders/orders.schemas';
import type {
  BranchRevenueDto,
  BranchRevenueSeriesDto,
  OrderStatusCountDto,
  OverviewReportDto,
  RevenuePointDto,
  RevenueReportDto,
} from '@/generated/api/reporting/reporting.schemas';
import { formatMoney } from '@/lib/format/money';
import {
  CHART_COLORS,
  LOOKBACK_DAYS,
  MAX_STATUS_SLICES,
  OVERVIEW_PERIOD,
  PERIOD_DESCRIPTION,
  type Granularity,
} from '../constants/dashboard.constants';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Backend gom kỳ theo giờ Việt Nam (`common/time/vietnam-time.ts`), khung trục phải cắt cùng múi. */
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const UNITS_PER_YEAR: Record<Exclude<Granularity, 'DAY'>, number> = {
  MONTH: 12,
  QUARTER: 4,
  YEAR: 1,
};

export interface ReportRange {
  from: string;
  to: string;
}

export interface RevenuePoint {
  /** Khoá kỳ thô của Backend (`YYYY-MM-DD`, `YYYY-MM`, `YYYY-Qn`, `YYYY`). */
  key: string;
  /** Nhãn trục ngắn. */
  label: string;
  /** Nhãn đầy đủ cho tooltip. */
  fullLabel: string;
  amount: number;
  orders: number;
}

export interface StatusSlice {
  key: string;
  name: string;
  value: number;
  color: string;
  /** Tỷ lệ đã định dạng kiểu Việt Nam, ví dụ `12,5%`. */
  percentLabel: string;
}

/** Trạng thái truy vấn rút gọn cho các khối trình bày; không mang DTO. */
export interface ReportQueryState {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  retry: () => void;
}

export type KpiKey =
  | 'netRevenue'
  | 'expectedRevenue'
  | 'inProgressRevenue'
  | 'shippingCollected'
  | 'ordersToday'
  | 'awaitingFulfillment'
  | 'refundedOrders';
export type KpiTone = 'brand' | 'blue' | 'violet' | 'amber' | 'rose' | 'slate';
export type KpiStatus = 'ready' | 'loading' | 'error' | 'denied';

export interface KpiCard {
  key: KpiKey;
  label: string;
  /** Kỳ số liệu của riêng thẻ; tổng quan luôn 30 ngày, doanh thu theo bộ chọn kỳ. */
  period: string;
  value: string;
  hint: string;
  tone: KpiTone;
  status: KpiStatus;
  retry?: () => void;
}

/**
 * Thẻ KPI → màn danh sách đã lọc sẵn đúng tập bản ghi tạo nên con số (cùng mốc cắt kỳ với API báo cáo).
 * CONTRACT:
 * - `awaitingFulfillment` = nhóm `AWAITING_SHIPMENT` (CONFIRMED|PICKING|PACKED).
 * - `netRevenue` = đơn `COMPLETED` hoàn tất từ đầu kỳ (cắt theo `completedAt`, như báo cáo doanh thu); phần đã
 *   hoàn tiền là khoản trừ riêng nên không thu hẹp danh sách này.
 * - `expectedRevenue` = đơn đúng trạng thái `DELIVERED` đặt từ đầu kỳ (cắt theo `placedAt`). Không dùng nhóm
 *   `DELIVERED` vì nhóm đó gồm cả `COMPLETED`.
 * - `ordersToday` = đơn đặt từ 0 giờ hôm nay theo giờ Việt Nam (khớp `ordersToday` của tổng quan).
 * Chỉ truyền mốc "từ", không truyền mốc "đến": con số được tính tại thời điểm tải, đơn mới sau đó vẫn thuộc kỳ.
 */
// `shippingCollected` không có bộ lọc danh sách đơn khớp đúng tập số liệu, nên thẻ không có liên kết thay vì
// dẫn tới một danh sách lệch số.
export function toKpiLinks(range: ReportRange, now: Date): Partial<Record<KpiKey, string>> {
  const [year, month, day] = vietnamDateParts(now.toISOString());
  const startOfToday = new Date(Date.UTC(year, month - 1, day) - VIETNAM_OFFSET_MS).toISOString();
  const query = (params: Record<string, string>) =>
    `/orders?${new URLSearchParams(params).toString()}`;
  return {
    netRevenue: query({ orderStatus: 'COMPLETED', completedFrom: range.from }),
    expectedRevenue: query({ orderStatus: 'DELIVERED', placedFrom: range.from }),
    ordersToday: query({ placedFrom: startOfToday }),
    awaitingFulfillment: `/orders?status=${OrderStatusGroup.AWAITING_SHIPMENT}`,
    // Đơn đã hoàn tiền: lọc theo trạng thái thanh toán REFUNDED, không giới hạn kỳ (thẻ này là nơi duy nhất hiện tiền hoàn của kỳ).
    refundedOrders: query({ paymentStatus: 'REFUNDED' }),
    // Nhóm IN_PROGRESS = đúng tập trạng thái và mốc `placedAt` mà báo cáo doanh thu dùng cho `inProgressRevenue`.
    inProgressRevenue: query({ status: OrderStatusGroup.IN_PROGRESS, placedFrom: range.from }),
  };
}

export function toReportRange(granularity: Granularity, now: Date): ReportRange {
  const from = new Date(now.getTime() - LOOKBACK_DAYS[granularity] * DAY_MS);
  return { from: from.toISOString(), to: now.toISOString() };
}

function vietnamDateParts(iso: string): [number, number, number] {
  const [year, month, day] = new Date(Date.parse(iso) + VIETNAM_OFFSET_MS)
    .toISOString()
    .slice(0, 10)
    .split('-');
  return [Number(year), Number(month), Number(day)];
}

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Mọi khoá kỳ trong khoảng, cùng định dạng và múi giờ với Backend. */
export function toPeriodKeys(range: ReportRange, granularity: Granularity): string[] {
  const [fromYear, fromMonth, fromDay] = vietnamDateParts(range.from);
  const [toYear, toMonth, toDay] = vietnamDateParts(range.to);
  const keys: string[] = [];
  if (granularity === 'DAY') {
    const end = Date.UTC(toYear, toMonth - 1, toDay);
    for (let time = Date.UTC(fromYear, fromMonth - 1, fromDay); time <= end; time += DAY_MS) {
      keys.push(new Date(time).toISOString().slice(0, 10));
    }
    return keys;
  }
  const perYear = UNITS_PER_YEAR[granularity];
  const unitOf = (month: number) => Math.floor(((month - 1) * perYear) / 12);
  const end = toYear * perYear + unitOf(toMonth);
  for (let index = fromYear * perYear + unitOf(fromMonth); index <= end; index += 1) {
    const year = Math.floor(index / perYear);
    const unit = (index % perYear) + 1;
    keys.push(
      granularity === 'MONTH'
        ? `${year}-${pad2(unit)}`
        : granularity === 'QUARTER'
          ? `${year}-Q${unit}`
          : `${year}`,
    );
  }
  return keys;
}

function toPeriodLabels(
  key: string,
  granularity: Granularity,
): { label: string; fullLabel: string } {
  const [year, part, day] = key.split('-');
  switch (granularity) {
    case 'DAY':
      return { label: `${day}/${part}`, fullLabel: `${day}/${part}/${year}` };
    case 'MONTH':
      return { label: `${part}/${year}`, fullLabel: `Tháng ${Number(part)}/${year}` };
    case 'QUARTER':
      return { label: `${part}/${year}`, fullLabel: `Quý ${part?.slice(1)}/${year}` };
    default:
      return { label: key, fullLabel: `Năm ${key}` };
  }
}

/**
 * Backend chỉ trả kỳ có phát sinh. Điền kỳ trống bằng 0 để trục thời gian liên tục — không thì
 * vùng doanh thu nối thẳng qua những ngày không bán được gì, trông như có doanh thu.
 * Không có điểm nào thì trả mảng rỗng để thẻ hiện empty state thay vì đường phẳng 0.
 */
export function toRevenueSeries(
  series: readonly RevenuePointDto[],
  granularity: Granularity,
  range: ReportRange,
): RevenuePoint[] {
  if (series.length === 0) return [];
  const byKey = new Map(series.map((point) => [point.date, point]));
  const keys = new Set([...toPeriodKeys(range, granularity), ...byKey.keys()]);
  return [...keys]
    .sort((left, right) => left.localeCompare(right))
    .map((key) => {
      const point = byKey.get(key);
      return {
        key,
        ...toPeriodLabels(key, granularity),
        amount: point ? Number(point.netAmount) : 0,
        orders: point?.orderCount ?? 0,
      };
    });
}

/** Một chi nhánh trên biểu đồ nhiều đường; `dataKey` là khoá cột trong `BranchTrendRow`. */
export interface BranchTrendLine {
  dataKey: string;
  name: string;
  color: string;
}

/** Một kỳ của biểu đồ: nhãn trục/tooltip + doanh thu thuần của từng chi nhánh theo `dataKey`. */
export type BranchTrendRow = { key: string; label: string; fullLabel: string } & Record<
  string,
  number | string
>;

export interface BranchTrend {
  lines: BranchTrendLine[];
  rows: BranchTrendRow[];
}

/** Một dòng bảng chi nhánh dưới biểu đồ: màu trùng đường của chi nhánh (null nếu ngoài top màu) + tỷ trọng. */
export interface BranchPerformanceRow extends BranchRevenueDto {
  color: string | null;
  /** % doanh thu thuần của chi nhánh trên tổng doanh thu thuần dương; null khi tổng ≤ 0. */
  sharePercent: number | null;
}

/**
 * Bảng chi nhánh của thẻ gộp "Chi nhánh": xếp theo doanh thu thuần giảm dần, gắn màu đường tương ứng trên biểu
 * đồ (bảng thay cho chú giải) và tỷ trọng. Khớp theo TÊN chi nhánh vì API gom cả hai danh sách theo tên.
 */
export function toBranchPerformanceRows(
  byBranch: readonly BranchRevenueDto[],
  trend: BranchTrend,
): BranchPerformanceRow[] {
  const colorOf = new Map(trend.lines.map((line) => [line.name, line.color]));
  const positiveTotal = byBranch.reduce((sum, row) => sum + Math.max(Number(row.netRevenue), 0), 0);
  return [...byBranch]
    .sort(
      (left, right) =>
        Number(right.netRevenue) - Number(left.netRevenue) ||
        left.branchName.localeCompare(right.branchName),
    )
    .map((row) => ({
      ...row,
      color: colorOf.get(row.branchName) ?? null,
      sharePercent:
        positiveTotal > 0 ? (Math.max(Number(row.netRevenue), 0) / positiveTotal) * 100 : null,
    }));
}

/**
 * Chuỗi doanh thu thuần theo kỳ của từng chi nhánh cho biểu đồ nhiều đường. Chi nhánh xếp theo tổng doanh thu
 * giảm dần và chỉ lấy tối đa `CHART_COLORS.length` để không lặp màu; kỳ chi nhánh không phát sinh điền 0 để các
 * đường cùng trục thời gian. Không chi nhánh nào có điểm thì trả rỗng (thẻ hiện empty state).
 */
export function toBranchTrend(
  branchSeries: readonly BranchRevenueSeriesDto[],
  granularity: Granularity,
  range: ReportRange,
): BranchTrend {
  const populated = branchSeries.filter((branch) => branch.points.length > 0);
  if (populated.length === 0) return { lines: [], rows: [] };
  const totalOf = (branch: BranchRevenueSeriesDto) =>
    branch.points.reduce((sum, point) => sum + Number(point.netAmount), 0);
  const top = [...populated]
    .sort(
      (left, right) =>
        totalOf(right) - totalOf(left) || left.branchName.localeCompare(right.branchName),
    )
    .slice(0, CHART_COLORS.length);
  const lines = top.map((branch, index) => ({
    dataKey: `branch${index}`,
    name: branch.branchName,
    color: CHART_COLORS[index],
  }));
  const keys = new Set(toPeriodKeys(range, granularity));
  top.forEach((branch) => branch.points.forEach((point) => keys.add(point.date)));
  const rows = [...keys]
    .sort((left, right) => left.localeCompare(right))
    .map((key) => {
      const row: BranchTrendRow = { key, ...toPeriodLabels(key, granularity) };
      top.forEach((branch, index) => {
        const point = branch.points.find((candidate) => candidate.date === key);
        row[lines[index].dataKey] = point ? Number(point.netAmount) : 0;
      });
      return row;
    });
  return { lines, rows };
}

/** Lát theo trạng thái; quá số màu thì gộp đuôi thành "Khác" để không lặp màu. */
export function toStatusSlices(rows: readonly OrderStatusCountDto[]): StatusSlice[] {
  const sorted = [...rows].sort((left, right) => right.count - left.count);
  const head = sorted.length > MAX_STATUS_SLICES ? sorted.slice(0, MAX_STATUS_SLICES - 1) : sorted;
  const rest = sorted.slice(head.length);
  const total = sorted.reduce((sum, row) => sum + row.count, 0);
  const entries = head.map((row) => ({
    key: row.status,
    // CONTRACT: OrderStatusCountDto.status là string thô ở domain reporting; giá trị thực luôn thuộc OrderStatus.
    name: orderStatusPresentation[row.status as OrderStatus]?.label ?? row.status,
    value: row.count,
  }));
  if (rest.length > 0) {
    entries.push({
      key: 'OTHER',
      name: 'Khác',
      value: rest.reduce((sum, row) => sum + row.count, 0),
    });
  }
  return entries.map((entry, index) => ({
    ...entry,
    color: CHART_COLORS[index],
    percentLabel: `${compactNumber.format(total > 0 ? (entry.value / total) * 100 : 0)}%`,
  }));
}

const compactNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** Tiền rút gọn cho trục đồ thị: 1,2 tr · 3,4 tỷ. Tooltip và bảng vẫn dùng `formatMoney` đầy đủ. */
export function formatCompactMoney(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${compactNumber.format(value / 1e9)} tỷ`;
  if (abs >= 1e6) return `${compactNumber.format(value / 1e6)} tr`;
  if (abs >= 1e3) return `${compactNumber.format(value / 1e3)} k`;
  return compactNumber.format(value);
}

export function toScopeLabel(scopes: ReadonlyArray<{ type: string }> | undefined): string {
  if (scopes?.some((scope) => scope.type === 'GLOBAL')) return 'Toàn hệ thống';
  const branchScopeCount = scopes?.filter((scope) => scope.type === 'BRANCH').length;
  return `${branchScopeCount ?? 0} chi nhánh được phân quyền`;
}

export interface KpiSource<T> {
  allowed: boolean;
  data: T | undefined;
  state: Pick<ReportQueryState, 'isPending' | 'isError' | 'retry'>;
}

export interface KpiInput {
  /** Mức gom đang xem: doanh thu/dự thu tính trên khoảng của mức này, không cố định 30 ngày. */
  granularity: Granularity;
  revenue: KpiSource<RevenueReportDto>;
  overview: KpiSource<OverviewReportDto>;
}

const DENIED_HINT = {
  revenue: 'Cần quyền xem doanh thu',
  overview: 'Cần quyền xem vận hành',
} as const;

/**
 * Trạng thái mỗi KPI đi theo đúng endpoint sở hữu dữ liệu. Lỗi tải không được hiện thành 0: số 0
 * đọc như "không có đơn/không thiếu hàng", trong khi thực tế là chưa biết.
 */
function kpi<T>(
  source: KpiSource<T>,
  deniedHint: string,
  base: Pick<KpiCard, 'key' | 'label' | 'period' | 'tone'>,
  read: (data: T | undefined) => Pick<KpiCard, 'value' | 'hint'>,
): KpiCard {
  if (!source.allowed) return { ...base, value: '—', hint: deniedHint, status: 'denied' };
  if (source.state.isError) {
    return {
      ...base,
      value: '—',
      hint: 'Không tải được số liệu',
      status: 'error',
      retry: source.state.retry,
    };
  }
  if (source.state.isPending) return { ...base, value: '—', hint: '', status: 'loading' };
  return { ...base, ...read(source.data), status: 'ready' };
}

export function toKpiCards({ granularity, revenue, overview }: KpiInput): KpiCard[] {
  const revenuePeriod = PERIOD_DESCRIPTION[granularity];
  return [
    // Số chính là doanh thu thuần: hoàn tiền không đổi trạng thái đơn, nên con số gộp vẫn đếm cả
    // đơn đã hoàn toàn bộ.
    kpi(
      revenue,
      DENIED_HINT.revenue,
      { key: 'netRevenue', label: 'Doanh thu', period: revenuePeriod, tone: 'brand' },
      // Tách hoàn tiền khỏi thẻ: tiền hoàn tính theo NGÀY HOÀN nên có thể thuộc đơn hoàn tất từ kỳ trước, trừ vào đây
      // sẽ ra số âm trong khi danh sách đơn hoàn tất của thẻ lại rỗng. Khoản hoàn nằm riêng ở thẻ "Tiền đã hoàn".
      (data) => ({
        value: formatMoney(data?.completedRevenue ?? 0),
        hint: `${data?.completedOrderCount ?? 0} đơn hoàn tất, chưa trừ hoàn tiền`,
      }),
    ),
    kpi(
      revenue,
      DENIED_HINT.revenue,
      { key: 'expectedRevenue', label: 'Dự thu', period: revenuePeriod, tone: 'violet' },
      (data) => ({
        value: formatMoney(data?.expectedRevenue ?? 0),
        hint: `${data?.expectedOrderCount ?? 0} đơn đã giao, chờ hoàn tất`,
      }),
    ),
    // CONTRACT: đơn đã xác nhận tới đang giao (đặt trong kỳ), chưa tính vào doanh thu thuần hay dự thu.
    kpi(
      revenue,
      DENIED_HINT.revenue,
      { key: 'inProgressRevenue', label: 'Đơn đang xử lý', period: revenuePeriod, tone: 'blue' },
      (data) => ({
        value: formatMoney(data?.inProgressRevenue ?? 0),
        hint: 'Tiền hàng đơn đã xác nhận tới đang giao',
      }),
    ),
    // CONTRACT: doanh thu đã loại phí ship; thẻ này cho thấy phí ship khách trả của đơn hoàn tất để đối chiếu tiền thu.
    kpi(
      revenue,
      DENIED_HINT.revenue,
      { key: 'shippingCollected', label: 'Phí ship đã thu', period: revenuePeriod, tone: 'slate' },
      (data) => ({
        value: formatMoney(data?.shippingCollected ?? 0),
        hint: 'Phí vận chuyển của đơn hoàn tất, không tính vào doanh thu',
      }),
    ),
    kpi(
      overview,
      DENIED_HINT.overview,
      { key: 'ordersToday', label: 'Đơn đặt hôm nay', period: 'Hôm nay', tone: 'blue' },
      (data) => ({
        value: String(data?.ordersToday ?? 0),
        hint: `${data?.ordersLast30Days ?? 0} đơn trong ${OVERVIEW_PERIOD}`,
      }),
    ),
    kpi(
      overview,
      DENIED_HINT.overview,
      { key: 'awaitingFulfillment', label: 'Đơn đang chờ giao', period: 'Hiện tại', tone: 'amber' },
      (data) => ({
        value: String(data?.ordersAwaitingFulfillment ?? 0),
        hint: `${data?.ordersCancelledLast30Days ?? 0} đơn huỷ trong ${OVERVIEW_PERIOD}`,
      }),
    ),
    kpi(
      revenue,
      DENIED_HINT.revenue,
      { key: 'refundedOrders', label: 'Tiền đã hoàn', period: revenuePeriod, tone: 'rose' },
      (data) => ({
        value: formatMoney(data?.refundedAmount ?? 0),
        hint: 'Bấm để xem các đơn đã hoàn tiền',
      }),
    ),
  ];
}
