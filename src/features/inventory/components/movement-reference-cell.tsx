import { Link } from 'react-router-dom';
import { Typography } from 'antd';
import type { InventoryMovementDto } from '@/generated/api/inventory/inventory.schemas';
import { movementReferenceInfo } from '../constants/inventory.constants';

export interface MovementReferenceActions {
  /** Mở chi tiết phiếu điều chỉnh ngay tại tab sổ kho. */
  onOpenAdjustment: (adjustmentId: string) => void;
  /** Mở chi tiết đơn hàng ngay tại tab sổ kho. */
  onOpenOrder: (orderId: string) => void;
}

/**
 * Ô "Chứng từ gốc" của sổ kho: tên loại + số chứng từ (bấm để xem chi tiết) + một câu giải thích vì sao tồn đổi.
 * Phiếu điều chỉnh và đơn hàng mở drawer tại chỗ; phiếu đổi trả chuyển sang trang Đổi trả; phiếu nhập/trả NCC
 * sang trang Mua hàng (trang này chưa mở thẳng theo id).
 */
export function MovementReferenceCell({ row, actions }: { row: InventoryMovementDto; actions: MovementReferenceActions }) {
  const info = movementReferenceInfo(row.referenceType);
  const code = row.referenceNo ?? `#${row.referenceId}`;
  const text = (
    <>
      {info.label} <strong>{code}</strong>
    </>
  );

  let target: React.ReactNode = text;
  if (row.referenceType === 'STOCK_ADJUSTMENT') {
    target = <Typography.Link onClick={() => actions.onOpenAdjustment(row.referenceId)}>{text}</Typography.Link>;
  } else if (row.referenceType === 'FULFILLMENT' && row.orderId) {
    target = <Typography.Link onClick={() => actions.onOpenOrder(row.orderId!)}>{text}</Typography.Link>;
  } else if (row.referenceType === 'RETURN_REQUEST') {
    target = <Link to={`/returns?id=${row.referenceId}`}>{text}</Link>;
  } else if (row.referenceType === 'GOODS_RECEIPT' || row.referenceType === 'SUPPLIER_RETURN') {
    target = <Link to="/procurement">{text}</Link>;
  }

  return (
    <div>
      <div>{target}</div>
      {info.description && <div className="text-xs text-slate-500">{info.description}</div>}
    </div>
  );
}
