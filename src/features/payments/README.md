# Payment management

> **Version:** 1.4.0  
> **Updated:** 2026-11-28  
> **Summary:** Xác nhận chuyển khoản khi khách chưa gửi ảnh (`PENDING`/`FAILED`, webhook SePay lỗi): cảnh báo + ghi chú bắt buộc; VNPay chỉ `NEED_REVIEW`. Hộp xác nhận tách thành `PaymentConfirmDialog` (dùng chung drawer + chi tiết đơn qua `PaymentConfirmByOrderDialog`).
> Trước đó: Mọi 409 của xác nhận/từ chối/tiền về trễ/hoàn tay đều tải lại chi tiết payment để lần gửi sau mang `expectedVersion` mới (test `payment-detail-drawer.test.tsx`).
> Trước đó: Nút "Gửi lại thông tin thanh toán" (`resendAdminPaymentInstruction`). Trước đó: Lọc/trang trên URL, drawer chuẩn `DetailDrawer`, từ chối bằng chứng qua `useConfirmWithReason`.

## Scope

- Route `/payments`, menu `Thanh toán`; server state thuộc TanStack Query.
- Dùng generated operations `listAdminPayments`, `getAdminPayment`, `confirmAdminPayment`, `rejectAdminPayment`.
- Permission hiển thị là `payment.view`; thao tác duyệt cần `payment.confirm`. Backend vẫn là nguồn kiểm tra quyền và branch scope.
- "Gửi lại thông tin thanh toán" (`resendAdminPaymentInstruction`, quyền `order.manage`): chỉ hiện cho chuyển khoản/VNPay `PENDING`/`FAILED`, đơn `PENDING_CONFIRMATION`, còn hạn (`model/payment-instruction-resend.policy.ts`); xác nhận trước khi gửi, báo lỗi theo mã `PAYMENT_INSTRUCTION_RESEND_*`, tải lại chi tiết khi trạng thái đã đổi/hết hạn.
- Chuyển khoản chỉ được xác nhận khi có bằng chứng chờ duyệt. COD chỉ được ghi nhận sau khi Order ở `DELIVERED`.
- Mutation gửi `expectedVersion` và `Idempotency-Key`; key chỉ được giữ khi retry đúng cùng payload, còn payload đổi sẽ sinh key mới.
- CONCURRENCY: mọi 409 (version cũ, trạng thái đã đổi, key đã dùng) refetch `getAdminPayment`; version mới làm đổi signature nên lần gửi kế tiếp có key mới.
- Sau mutation, Payment detail được cập nhật từ response; Payment list, Order detail và mọi trang Order list đều bị invalidate vì summary status đã thay đổi.

## Xác nhận thanh toán (2026-11-28)

- `PaymentConfirmDialog` (export qua barrel): form số tiền thực nhận (điền sẵn số phải thu), mã giao dịch/đối soát, ghi chú; Idempotency-Key theo (payment, version, nội dung); 409 → invalidate chi tiết payment. CACHE sau khi xác nhận: chi tiết payment, danh sách payment, chi tiết + danh sách đơn, phiếu xuất theo đơn.
- `canConfirmPayment` (`model/payment-confirm.policy.ts`): chuyển khoản `PENDING`/`FAILED`/`AWAITING_CONFIRMATION`/`NEED_REVIEW`; VNPay chỉ `NEED_REVIEW`; COD khi đơn đã giao. `isConfirmWithoutEvidence` (chuyển khoản `PENDING`/`FAILED`) → Alert "Khách chưa gửi ảnh chuyển khoản" + ghi chú ≥ `BANK_STATEMENT_NOTE_MIN_LENGTH` (5, khớp API `PAYMENT_CONFIRM_NOTE_REQUIRED`).
- `PaymentConfirmByOrderDialog`: từ chi tiết đơn, `listAdminPayments({ orderId })` → `getAdminPayment` → `PaymentConfirmDialog`; đơn chưa có payment trong phạm vi → thông báo.
- Mã giao dịch nhập ở đây được API dùng để tự đối soát nếu webhook SePay về trễ (không báo hoàn tiền sai).

## UI states and maintenance

- `search`, `status`, `method`, `page` nằm trên URL; đổi bộ lọc xoá `page`.
- Page/table/drawer có loading (skeleton), empty, error (có "Thử lại") và disabled-action state; `PermissionRoute` xử lý forbidden ở route.
- Xác nhận đủ tiền dùng `FormModal` (hỏi lại khi đóng lúc đã nhập); từ chối bằng chứng dùng `useConfirmWithReason` (lý do ≥ 3 ký tự).
- `paymentOrderStatusLabels` là nhãn trạng thái đơn riêng của payments vì `orders` đã phụ thuộc `payments` (không import ngược); khoá theo `OrderStatus` generated.
- `PaymentTable` là presentation component và có Storybook cho dữ liệu nhiều trạng thái.
- Khi contract/state thay đổi: sửa API producer, export OpenAPI, sync contract, regenerate SDK rồi cập nhật mapping/constants tại feature này. Không sửa `src/generated/api` thủ công.

## Revision history

| Version | Date | Change summary |
| --- | --- | --- |
| 1.4.0 | 2026-11-28 | Xác nhận tay chuyển khoản chưa có ảnh; `PaymentConfirmDialog`/`PaymentConfirmByOrderDialog` dùng chung; policy + test. |
| 1.3.1 | 2026-11-16 | 409 khi xác nhận/từ chối/ghi tiền về trễ/hoàn tay → refetch chi tiết; regression test drawer. |
| 1.3.0 | 2026-11-07 | Nút gửi lại email thông tin thanh toán cho đơn chờ thanh toán. |
| 1.2.0 | 2026-10-10 | URL filters, `StatusTag`/tone cho thanh toán và bằng chứng, `DetailDrawer`, `FormModal`, `useConfirmWithReason`. |
| 1.1.0 | 2026-09-12 | Đồng bộ cache Order sau review Payment và khóa idempotency theo payload signature. |
| 1.0.0 | 2026-09-12 | Tạo feature note cho Payment Admin V1. |
