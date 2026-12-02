import type { ReactNode } from 'react';
import { CheckCircleOutlined, CreditCardOutlined, SwapOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { StatusTag } from '@/foundation/management';
import { paymentStatusPresentation } from '../constants/order.constants';
import type { OrderDetailView } from '../model/order.mapper';
import { OrderInfoCard, OrderInfoRow } from './order-info-card';

interface OrderPaymentCardProps {
  order: OrderDetailView;
  renderShipmentStatus?: (status: string) => ReactNode;
  /** PERMISSION: chỉ truyền khi `canChangeFulfillmentLocation`; API vẫn kiểm quyền ở cả hai chi nhánh. */
  onChangeFulfillmentLocation?: () => void;
  /** PERMISSION: chỉ truyền khi `canConfirmOrderPayment`; API vẫn kiểm `payment.confirm` + trạng thái. */
  onConfirmPayment?: () => void;
}

export function OrderPaymentCard({
  order,
  renderShipmentStatus,
  onChangeFulfillmentLocation,
  onConfirmPayment,
}: OrderPaymentCardProps) {
  const { shipment } = order;
  return (
    <OrderInfoCard icon={<CreditCardOutlined />} title="Thanh toán & Chi nhánh">
      <div className="space-y-2 text-xs">
        <OrderInfoRow label="Trạng thái thanh toán:">
          <StatusTag status={order.paymentStatus} presentations={paymentStatusPresentation} />
        </OrderInfoRow>
        <OrderInfoRow label="Phương thức:" valueClassName="font-medium text-slate-700">
          {order.paymentMethodLabel}
        </OrderInfoRow>
        <OrderInfoRow label="Thanh toán lúc:">{order.paidAtLabel}</OrderInfoRow>
        {onConfirmPayment && (
          <div className="flex justify-end">
            <Button type="link" size="small" icon={<CheckCircleOutlined />} className="px-0" onClick={onConfirmPayment}>
              Xác nhận đã nhận tiền
            </Button>
          </div>
        )}
        {shipment && (
          <>
            <OrderInfoRow label="Giao vận:" divided>
              {renderShipmentStatus?.(shipment.status)}
            </OrderInfoRow>
            <OrderInfoRow label="Vận đơn:" valueClassName="font-medium text-slate-700">
              {shipment.carrierCode ? `${shipment.carrierCode} · ` : ''}
              {shipment.trackingHref ? (
                <a href={shipment.trackingHref} target="_blank" rel="noopener noreferrer">
                  {shipment.trackingNo}
                </a>
              ) : (
                (shipment.trackingNo ?? 'Chưa có')
              )}
            </OrderInfoRow>
            {shipment.shippedAtLabel && (
              <OrderInfoRow label="Bàn giao lúc:">{shipment.shippedAtLabel}</OrderInfoRow>
            )}
            {shipment.deliveredAtLabel && (
              <OrderInfoRow label="Giao thành công:">{shipment.deliveredAtLabel}</OrderInfoRow>
            )}
          </>
        )}
        <OrderInfoRow label="Chi nhánh xuất:" divided valueClassName="font-medium text-slate-800">
          {order.branchName}
        </OrderInfoRow>
        <OrderInfoRow label="Kho thực xuất:" valueClassName="text-slate-600">
          {order.warehouseName}
        </OrderInfoRow>
        {onChangeFulfillmentLocation && (
          <div className="flex justify-end">
            <Button type="link" size="small" icon={<SwapOutlined />} className="px-0" onClick={onChangeFulfillmentLocation}>
              Đổi nơi gửi hàng
            </Button>
          </div>
        )}
      </div>
    </OrderInfoCard>
  );
}
