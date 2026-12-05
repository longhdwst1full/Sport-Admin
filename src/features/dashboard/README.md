# Dashboard — maintenance note

> **Document version:** 2.8.0
>
> **Last updated:** 2026-12-03
>
> **Change summary:** Thẻ "Đơn đang xử lý" có link sang danh sách đơn lọc theo nhóm IN_PROGRESS + mốc đầu kỳ; bỏ thẻ "Tồn dưới ngưỡng" (còn 6 thẻ KPI). Trước đó: Thêm 2 thẻ KPI từ báo cáo doanh thu: "Đơn đang xử lý" (`inProgressRevenue`, tiền hàng đơn CONFIRMED..SHIPPED đặt trong kỳ) và "Phí ship đã thu" (`shippingCollected`, phí ship đơn hoàn tất, không tính vào doanh thu). Hai thẻ không có link vì danh sách đơn không có bộ lọc khớp đúng tập số liệu. Giữ tên "Dự thu". Trước đó: Thêm biểu đồ nhiều đường "Doanh thu theo chi nhánh" (`BranchRevenueTrendCard`, `toBranchTrend` đọc `branchSeries`): doanh thu thuần từng chi nhánh theo kỳ, tối đa 6 chi nhánh, kỳ trống điền 0; doanh thu đã tách phí ship. Trước đó: Link KPI lọc đúng tập tạo nên con số: Doanh thu thuần = `/orders?orderStatus=COMPLETED&completedFrom=<đầu kỳ>`, Dự thu = `orderStatus=DELIVERED&placedFrom=<đầu kỳ>` (không dùng nhóm DELIVERED vì gồm cả COMPLETED), Đơn hôm nay = `placedFrom=<0h VN>`; tính bằng `toKpiLinks(range, now)`. Trước đó: Link KPI khớp con số: "Đơn đang chờ giao" = `statusGroup=AWAITING_SHIPMENT` (CONFIRMED|PICKING|PACKED), "Tồn dưới ngưỡng" = `LOW_STOCK` (không gồm hết hàng). Trước đó: Vỏ thẻ + chuỗi trạng thái dùng chung (`DashboardCard`/`CardStateBody`); KPI hiện lỗi thay vì 0; chuỗi kỳ điền kỳ trống theo giờ VN; bộ chọn kỳ chuyển lên hero.

## Trình bày

- Mọi khối dùng `components/dashboard-card.tsx`: `DashboardCard` (vỏ + header) và `CardStateBody`
  (thiếu quyền → lỗi → đang tải → rỗng → nội dung, cùng `minHeight` để không giật layout).
- KPI mang `status` (`ready|loading|error|denied`) theo đúng endpoint; lỗi hiện `—` + "Thử lại",
  **không** hiện 0. Chỉ thẻ `ready` mới là link sang màn danh sách.
- Bộ chọn kỳ nằm ở hero; khối tổng quan (đơn hôm nay, đang chờ giao, đơn theo trạng thái, tồn) ghi
  kỳ riêng vì Backend cố định 30 ngày/hiện tại.
- `toRevenueSeries` điền kỳ trống bằng 0 (khoá kỳ theo giờ Việt Nam như `vietnam-time.ts`), trả
  rỗng khi Backend không có điểm nào để thẻ hiện empty state.
- `KPI_LINKS` phải trỏ tới đúng bộ lọc mà API dùng để đếm (cùng phạm vi chi nhánh):
  `awaitingFulfillment` → `/orders?status=AWAITING_SHIPMENT` (API đếm `ORDER_STATUS_BY_GROUP.AWAITING_SHIPMENT`),
  `inProgressRevenue` → `/orders?status=IN_PROGRESS&placedFrom=<đầu kỳ>` (nhóm IN_PROGRESS = CONFIRMED|PICKING|PACKED|SHIPPED, cùng tập với `ReportingService.revenue`). Thẻ "Tồn dưới ngưỡng" đã bỏ khỏi tổng quan; báo cáo hàng cần nhập vẫn tải được ở nút "Tải hàng cần nhập".
  Quyết định 2026-10-17: "chờ giao" = đã xác nhận/đang soạn-đóng gói, chưa bàn giao vận chuyển; đơn SHIPPED,
  giao thất bại hay chờ xác nhận không tính.
- Donut trạng thái tối đa `CHART_COLORS.length` lát; phần đuôi gộp "Khác". Chú giải là HTML (số + %).

## Biểu đồ và bảng màu

- Bộ chọn kỳ đổi **cả** `granularity` lẫn khoảng thời gian gửi lên: gom theo quý trên 30 ngày mặc
  định của Backend chỉ cho đúng một cột. Khoảng mặc định: ngày 30 ngày · tháng 12 tháng · quý 8 quý ·
  năm 5 năm.
- Biểu đồ doanh thu và biểu đồ số đơn dùng chung một khoảng và một mức gom, nên hai biểu đồ luôn nói
  về cùng một tập đơn.
- `CHART_COLORS` là bảng màu phân loại **thứ tự cố định**, không xoay vòng. Bảng cũ trượt kiểm tra:
  cặp hồng/đỏ cạnh nhau chỉ cách ΔE 11.4 với mắt thường (ngưỡng 15) và hai màu dưới 3:1 tương phản
  với nền. Bảng hiện tại đạt cả sáu kiểm tra ở nền sáng lẫn nền tối — đổi màu phải chạy lại trình
  kiểm tra, không ước lượng bằng mắt.
- Biểu đồ một chuỗi không dựng chú giải (tiêu đề thẻ đã nói đó là gì); biểu đồ nhiều chuỗi luôn có
  chú giải để danh tính không chỉ dựa vào màu.
- Hiệu ứng hiện thẻ tôn trọng `prefers-reduced-motion`.

## Phạm vi

Trang tổng quan cho người vận hành cửa hàng: doanh thu, đơn hàng, tồn kho cần nhập.
**Không** còn hiển thị số liệu về tiến độ code (số model đã rà soát, module có API) — đó là
thông tin dành cho người phát triển, không thuộc màn hình vận hành.

## Operation sử dụng

| Operation                   | Quyền                   | Dùng cho                                  |
| --------------------------- | ----------------------- | ----------------------------------------- |
| `getAdminReportOverview`    | `report.operation.view` | Thẻ đơn hàng, biểu đồ đơn theo trạng thái |
| `getAdminReportRevenue`     | `report.revenue.view`   | Thẻ doanh thu, biểu đồ theo ngày          |
| `getAdminReportInventory`   | `report.inventory.view` | Thẻ tồn dưới ngưỡng, bảng cần nhập thêm   |
| `getAdminReportTopProducts` | `report.revenue.view`   | Bảng bán chạy                             |
| `getAdminReportTopCustomers` | `report.revenue.view`  | Bảng khách mua nhiều                      |
| `listAdminOrders` + `confirmAdminOrder` | `order.view` / `order.manage` | Thẻ đơn chờ xác nhận |
| `listJobHealth`             | `system.module.view`    | Thẻ tác vụ nền                            |

## Bất biến

- **Doanh thu theo vòng đời đơn**: thuần = đơn `COMPLETED` (cắt theo `completedAt`) trừ hoàn tiền
  `SUCCEEDED` trong kỳ; đơn `DELIVERED` là dự thu. Định nghĩa nằm ở `reporting.service.ts`.
- **Số liệu bị giới hạn theo phạm vi chi nhánh** của người đăng nhập. Quản lý chi nhánh không
  nhìn thấy doanh thu toàn hệ thống.
- **Không gọi API doanh thu khi thiếu quyền.** `report.revenue.view` và `report.inventory.view`
  được kiểm ở client bằng `useCan` để không phát request chắc chắn bị từ chối; backend vẫn là
  nơi quyết định.
- Khối đơn chờ chỉ mount khi có `order.view`; quyền `order.manage` tiếp tục quyết định nút Duyệt.
  Route Dashboard không được phép tạo request 403 chỉ vì tài khoản có quyền báo cáo nhưng không
  có quyền xem đơn hàng.
- Mọi ô trống đều có empty state nói rõ lý do (chưa có dữ liệu / thiếu quyền), không hiện số 0
  gây hiểu nhầm là doanh thu bằng không.
- KPI dùng `DashboardStatCard`; loading của mỗi KPI đi theo đúng endpoint sở hữu dữ liệu. Không
  dùng trạng thái loading của Overview để che Revenue/Inventory hoặc ngược lại.
- Màu sắc, font, radius và shadow kế thừa Admin design tokens/Tailwind (`admin`, `slate`,
  `shadow-card`); không sao chép token riêng từ project tham chiếu.

## Checklist khi sửa

- [ ] Đường dẫn tải báo cáo chỉ lấy từ `REPORT_EXPORT_PATH` (đọc phần tử đầu của `getExportAdminReport*QueryKey()`), không viết tay `/api/v1/...`.

- [ ] Không đưa số liệu ước lượng hay chỉ số tăng trưởng viết cứng vào thẻ thống kê.
- [ ] Thêm trạng thái đơn mới phải cập nhật `ORDER_STATUS_LABELS`, nếu không biểu đồ hiện mã thô.
- [ ] Đổi định nghĩa doanh thu phải sửa đồng thời ở `api/src/modules/reporting/reporting.service.ts`.

## Revision history

| Version | Date       | Change summary                                                             |
| ------- | ---------- | -------------------------------------------------------------------------- |
| 2.8.0   | 2026-12-03 | Thẻ "Đơn đang xử lý" và "Phí ship đã thu" (không link); lưới KPI 7 thẻ. |
| 2.7.0   | 2026-12-02 | Biểu đồ nhiều đường theo chi nhánh (`branchSeries`); doanh thu là tiền hàng, không gồm phí ship. |
| 2.5.0   | 2026-10-17 | KPI chờ giao/tồn dưới ngưỡng đếm đúng bộ lọc của link; hint tồn ghi rõ chưa gồm hết hàng. |
| 2.4.0   | 2026-10-13 | Card shell chung, KPI lỗi ≠ 0, điền kỳ trống, donut gộp "Khác", bộ chọn kỳ ở hero. |
| 2.3.0   | 2026-10-10 | `TopRankingCard` dùng chung; `REPORT_EXPORT_PATH` thay đường dẫn viết tay. |
| 2.1.0   | 2026-09-18 | Làm mới hierarchy, KPI, biểu đồ và thẻ đơn chờ; loading theo từng API.     |
| 2.0.0   | 2026-09-15 | Chuyển sang số liệu kinh doanh thật; gỡ `system-module-list`.              |
| 1.0.0   | 2026-09-04 | Bản đầu, hiển thị tiến độ rà soát model.                                   |
