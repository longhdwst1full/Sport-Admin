import { yupResolver } from '@hookform/resolvers/yup';
import { useQueryClient } from '@tanstack/react-query';
import { App, Form, Image, Input, InputNumber, Select } from 'antd';
import { useEffect, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import * as yup from 'yup';
import { VariantLabel } from '@/foundation/typography/variant-label';
import {
  getListInventoryBalancesQueryKey,
  getListInventoryMovementsQueryKey,
  getListStockAdjustmentsQueryKey,
  useCreateStockAdjustment,
  useListInventoryBalances,
} from '@/generated/api/inventory/inventory';
import {
  StockAdjustmentType,
  StockAdjustmentReason,
  type InventoryBalanceDto,
} from '@/generated/api/inventory/inventory.schemas';
import { getApiErrorMessage } from '@/lib/api/error';
import { cloudinaryThumbnailUrl, THUMBNAIL_DPR } from '@/lib/media/cloudinary-url';
import { FormDrawer } from '@/foundation/overlay';
import { adjustmentReasonOptions, adjustmentTypeOptions } from '../constants/inventory.constants';
import { useVariantOptions } from '../hooks/use-variant-options';
import { useWarehouseOptions } from '../hooks/use-warehouse-options';

interface StockAdjustmentValues {
  warehouseCode: string;
  sku: string;
  adjustmentType: StockAdjustmentType;
  reasonCode: StockAdjustmentReason;
  externalReference?: string;
  sourceName?: string;
  quantityDelta: number;
  reason: string;
}

const schema: yup.ObjectSchema<StockAdjustmentValues> = yup.object({
  warehouseCode: yup.string().trim().required('Chọn kho'),
  sku: yup.string().trim().required('Chọn SKU'),
  adjustmentType: yup.mixed<StockAdjustmentType>()
    .oneOf(Object.values(StockAdjustmentType))
    .required('Chọn loại phiếu'),
  reasonCode: yup.mixed<StockAdjustmentReason>()
    .oneOf(Object.values(StockAdjustmentReason))
    .required('Chọn nguyên nhân'),
  externalReference: yup.string().trim().when('adjustmentType', {
    is: StockAdjustmentType.MANUAL_RECEIPT,
    then: (value) => value.required('Nhập số chứng từ nguồn').max(100, 'Tối đa 100 ký tự'),
    otherwise: (value) => value.optional().strip(),
  }),
  sourceName: yup.string().trim().max(255, 'Tối đa 255 ký tự').optional(),
  quantityDelta: yup.number()
    .typeError('Nhập số lượng thay đổi')
    .integer('Số lượng phải là số nguyên')
    .notOneOf([0], 'Số lượng thay đổi phải khác 0')
    .test('receipt-positive', 'Phiếu nhập chỉ nhận số lượng dương', function validate(value) {
      return this.parent.adjustmentType === StockAdjustmentType.CORRECTION
        || (typeof value === 'number' && value > 0);
    })
    .required('Nhập số lượng thay đổi'),
  reason: yup.string().trim().required('Nhập lý do điều chỉnh').min(5, 'Lý do cần ít nhất 5 ký tự'),
});

export function StockAdjustmentDrawer({
  open,
  balance,
  onClose,
  onCreated,
}: {
  open: boolean;
  balance?: InventoryBalanceDto;
  onClose: () => void;
  /** Ghi phiếu thành công; không truyền thì chỉ đóng drawer. */
  onCreated?: () => void;
}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const idempotencyKey = useRef(crypto.randomUUID());
  const form = useForm<StockAdjustmentValues>({
    resolver: yupResolver(schema),
    defaultValues: {
      warehouseCode: '',
      sku: '',
      adjustmentType: StockAdjustmentType.CORRECTION,
      reasonCode: StockAdjustmentReason.MANUAL,
      externalReference: '',
      sourceName: '',
      quantityDelta: 0,
      reason: '',
    },
  });
  const warehouseCode = form.watch('warehouseCode');
  const adjustmentType = form.watch('adjustmentType');
  const warehouses = useWarehouseOptions({ enabled: open });
  const variants = useVariantOptions({ enabled: open });
  const sku = form.watch('sku');
  // Mở từ nút "Tạo phiếu" (không có dòng tồn): chọn kho + SKU xong thì tra dòng tồn để hiện ảnh/tên/tồn hiện tại.
  const lookup = useListInventoryBalances(
    { warehouseCode, search: sku, limit: 5 },
    { query: { enabled: open && !balance && Boolean(warehouseCode && sku), retry: false } },
  );
  const selected = balance ?? lookup.data?.items.find((item) => item.sku === sku && item.warehouseCode === warehouseCode);

  useEffect(() => {
    if (!open) return;
    form.reset({
      warehouseCode: balance?.warehouseCode ?? '',
      sku: balance?.sku ?? '',
      adjustmentType: StockAdjustmentType.CORRECTION,
      reasonCode: StockAdjustmentReason.MANUAL,
      externalReference: '',
      sourceName: '',
      quantityDelta: 0,
      reason: '',
    });
  }, [balance, form, open]);

  const mutation = useCreateStockAdjustment({
    request: { headers: { 'Idempotency-Key': idempotencyKey.current } },
    mutation: {
      onSuccess: async (result) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getListInventoryBalancesQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getListInventoryMovementsQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getListStockAdjustmentsQueryKey() }),
        ]);
        void message.success(`Đã ghi phiếu ${result.adjustmentNo}.`);
        if (onCreated) onCreated();
        else onClose();
      },
      onError: (error) =>
        void message.error(getApiErrorMessage(error, 'Không thể điều chỉnh tồn kho.')),
    },
  });
  const submit = form.handleSubmit((values) => {
    mutation.mutate({
      data: {
        warehouseCode: values.warehouseCode,
        adjustmentType: values.adjustmentType,
        reasonCode: values.reasonCode,
        ...(values.externalReference ? { externalReference: values.externalReference } : {}),
        ...(values.sourceName ? { sourceName: values.sourceName } : {}),
        reason: values.reason,
        items: [{ sku: values.sku, quantityDelta: values.quantityDelta }],
      },
    });
  });

  return (
    <FormDrawer
      title={balance ? `Điều chỉnh tồn — ${balance.sku}` : 'Điều chỉnh tồn kho'}
      size="sm"
      open={open}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitting={mutation.isPending}
      submitText="Ghi điều chỉnh"
      isDirty={() => form.formState.isDirty}
    >
      <Form layout="vertical" onFinish={() => void submit()}>
        {selected && (
          <div className="mb-5 flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            {selected.imageUrl ? (
              <Image
                width={72}
                height={72}
                src={cloudinaryThumbnailUrl(selected.imageUrl, { width: 72 * THUMBNAIL_DPR })}
                preview={{ src: selected.imageUrl }}
                alt={selected.productName}
                className="rounded-lg object-cover"
              />
            ) : (
              <div className="flex size-[72px] shrink-0 items-center justify-center rounded-lg bg-slate-200 text-xs text-slate-500">
                Chưa có ảnh
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate font-semibold text-slate-900">{selected.productName}</div>
              <VariantLabel variantName={selected.variantName} productName={selected.productName} color={selected.color} size={selected.size} />
              <div className="text-xs text-slate-500">
                SKU <span className="font-mono">{selected.sku}</span> · Kho {selected.warehouseCode}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Tồn vật lý <strong>{selected.onHand}</strong> · Đang giữ <strong>{selected.reserved}</strong> · Có thể bán{' '}
                <strong>{selected.available}</strong>
              </div>
              <div className="mt-1 text-xs text-slate-500">Điều chỉnh tạo phiếu mới, không sửa lịch sử tồn kho.</div>
            </div>
          </div>
        )}
        <Form.Item label="Kho" required validateStatus={form.formState.errors.warehouseCode ? 'error' : undefined} help={form.formState.errors.warehouseCode?.message}>
          <Controller
            name="warehouseCode"
            control={form.control}
            render={({ field }) => (
              <Select
                {...field}
                showSearch
                filterOption={false}
                onSearch={warehouses.onSearch}
                loading={warehouses.query.isFetching}
                options={warehouses.options}
                onChange={(value) => {
                  field.onChange(value);
                  form.setValue('sku', '');
                }}
              />
            )}
          />
        </Form.Item>
        <Form.Item label="Loại phiếu" required validateStatus={form.formState.errors.adjustmentType ? 'error' : undefined} help={form.formState.errors.adjustmentType?.message}>
          <Controller name="adjustmentType" control={form.control} render={({ field }) => <Select {...field} options={adjustmentTypeOptions} />} />
        </Form.Item>
        <Form.Item label="Nguyên nhân" required validateStatus={form.formState.errors.reasonCode ? 'error' : undefined} help={form.formState.errors.reasonCode?.message}>
          <Controller name="reasonCode" control={form.control} render={({ field }) => <Select {...field} options={adjustmentReasonOptions} />} />
        </Form.Item>
        {adjustmentType === StockAdjustmentType.MANUAL_RECEIPT && (
          <>
            <Form.Item label="Số chứng từ nguồn" required validateStatus={form.formState.errors.externalReference ? 'error' : undefined} help={form.formState.errors.externalReference?.message}>
              <Controller name="externalReference" control={form.control} render={({ field }) => <Input {...field} placeholder="VD: PN-2026-0001" maxLength={100} />} />
            </Form.Item>
            <Form.Item label="Nhà cung cấp / nguồn nhập" extra="Dùng để đối chiếu chứng từ.">
              <Controller name="sourceName" control={form.control} render={({ field }) => <Input {...field} maxLength={255} />} />
            </Form.Item>
          </>
        )}
        <Form.Item label="SKU" required validateStatus={form.formState.errors.sku ? 'error' : undefined} help={form.formState.errors.sku?.message}>
          <Controller
            name="sku"
            control={form.control}
            render={({ field }) => (
              <Select
                {...field}
                showSearch
                filterOption={false}
                onSearch={variants.onSearch}
                loading={variants.query.isFetching}
                disabled={!warehouseCode}
                options={variants.options}
              />
            )}
          />
        </Form.Item>
        <Form.Item label="Số lượng thay đổi" required extra={adjustmentType === StockAdjustmentType.CORRECTION ? 'Dùng số dương để nhập thêm, số âm để giảm tồn.' : 'Phiếu nhập chỉ chấp nhận số nguyên dương.'} validateStatus={form.formState.errors.quantityDelta ? 'error' : undefined} help={form.formState.errors.quantityDelta?.message}>
          <Controller name="quantityDelta" control={form.control} render={({ field }) => <InputNumber {...field} precision={0} className="w-full" />} />
        </Form.Item>
        <Form.Item label="Lý do" required validateStatus={form.formState.errors.reason ? 'error' : undefined} help={form.formState.errors.reason?.message}>
          <Controller name="reason" control={form.control} render={({ field }) => <Input.TextArea {...field} rows={4} />} />
        </Form.Item>
      </Form>
    </FormDrawer>
  );
}
