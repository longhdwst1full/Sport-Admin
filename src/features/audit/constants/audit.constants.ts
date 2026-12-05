import { toOptions } from '@/shared/utils/options';

/**
 * Loại dữ liệu đang được ghi audit. API nhận chuỗi tự do (không có enum trong contract) nên đây là
 * danh sách lọc gợi ý; mã lạ trong log vẫn hiển thị nguyên văn qua `entityTypeLabel`.
 */
const ENTITY_TYPE_LABELS = {
  USER: 'Người dùng',
  USER_ROLE_ASSIGNMENT: 'Gán vai trò',
  PRODUCT: 'Sản phẩm',
  PRODUCT_VARIANT: 'Biến thể sản phẩm',
  PRODUCT_PRICE: 'Giá sản phẩm',
  INVENTORY_BALANCE: 'Tồn kho',
  MEDIA_ASSET: 'Tệp media',
  MEDIA_PROVIDER_ASSET: 'Tệp media (nhà cung cấp)',
  PRODUCT_MEDIA: 'Ảnh/video sản phẩm',
  PRODUCT_BUNDLE: 'Combo sản phẩm',
  PRODUCT_REVIEW: 'Đánh giá sản phẩm',
  CATEGORY: 'Danh mục',
  BRAND: 'Thương hiệu',
  ATTRIBUTE: 'Thuộc tính',
  ORDER: 'Đơn hàng',
  PAYMENT: 'Thanh toán',
  FULFILLMENT: 'Giao hàng',
  CUSTOMER: 'Khách hàng',
  CHECKOUT_SESSION: 'Phiên thanh toán',
  INVENTORY_RESERVATION: 'Giữ hàng',
  STOCK_ADJUSTMENT: 'Điều chỉnh tồn',
  STOCK_TRANSFER: 'Chuyển kho',
  STOCKTAKE: 'Kiểm kê',
  PURCHASE_ORDER: 'Đơn đặt hàng NCC',
  GOODS_RECEIPT: 'Phiếu nhập kho',
  SUPPLIER: 'Nhà cung cấp',
  SUPPLIER_RETURN: 'Trả hàng NCC',
  FLASH_SALE_CAMPAIGN: 'Chiến dịch flash sale',
  FLASH_SALE_ITEM: 'Sản phẩm flash sale',
  BRANCH: 'Chi nhánh',
  ROLE: 'Vai trò',
  SYSTEM_PARAMETER: 'Tham số hệ thống',
  EMAIL_TEMPLATE: 'Mẫu email',
  BANNER: 'Banner',
  CONTENT_POST: 'Bài viết',
  CMS_POST: 'Bài viết (đã xoá)',
  CMS_SOCIAL_POST: 'Bài mạng xã hội',
  JOB: 'Tác vụ nền',
  OUTBOX_EVENT: 'Sự kiện thông báo',
  DEAD_LETTER: 'Thông báo lỗi',
} as const satisfies Record<string, string>;

export const ENTITY_TYPE_OPTIONS = toOptions(ENTITY_TYPE_LABELS);

export const entityTypeLabel = (value: string): string =>
  (ENTITY_TYPE_LABELS as Record<string, string>)[value] ?? value;

/** CONTRACT: `actorType` là chuỗi tự do (API: USER/SYSTEM/GUEST, một số luồng ghi CUSTOMER). */
const ACTOR_TYPE_LABELS: Record<string, string> = {
  USER: 'Nhân viên',
  SYSTEM: 'Hệ thống',
  GUEST: 'Khách vãng lai',
  CUSTOMER: 'Khách hàng',
};

export const actorTypeLabel = (value: string): string => ACTOR_TYPE_LABELS[value] ?? value;
