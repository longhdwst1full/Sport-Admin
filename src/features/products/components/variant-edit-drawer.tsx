import { yupResolver } from '@hookform/resolvers/yup';
import { App, Descriptions, Form, Input } from 'antd';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import * as yup from 'yup';
import { FormDrawer } from '@/foundation/overlay';
import { useUpdateAdminProductVariant } from '@/generated/api/catalog/catalog';
import type { ProductVariantDto } from '@/generated/api/catalog/catalog.schemas';
import { getApiErrorMessage, getApiFieldErrors } from '@/lib/api/error';
import { VARIANT_DIMENSION_FIELDS, VARIANT_OPTION_FIELDS } from '../constants/product-list.constants';
import { VARIANT_FIELD_RULES } from '../model/product-form.schema';
import { toUpdateVariantDto, toVariantEditValues, type VariantEditValues } from '../model/variant-edit.mapper';
import { FieldItem, VariantNumberInput } from './product-form/form-field-parts';

/** Cùng luật ô với form Tạo; riêng khối lượng bắt buộc vì PATCH gửi đủ các ô. SKU/barcode chỉ đọc. */
const schema: yup.ObjectSchema<VariantEditValues> = yup.object({
  name: VARIANT_FIELD_RULES.name,
  color: VARIANT_FIELD_RULES.color,
  size: VARIANT_FIELD_RULES.size,
  weightGrams: VARIANT_FIELD_RULES.weightGrams.typeError('Nhập khối lượng').required('Nhập khối lượng'),
  lengthMm: VARIANT_FIELD_RULES.lengthMm,
  widthMm: VARIANT_FIELD_RULES.widthMm,
  heightMm: VARIANT_FIELD_RULES.heightMm,
});

export function VariantEditDrawer({
  variant,
  onClose,
  onUpdated,
}: {
  variant?: ProductVariantDto;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const { message } = App.useApp();
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<VariantEditValues>({ resolver: yupResolver(schema) });
  const update = useUpdateAdminProductVariant({
    mutation: {
      onSuccess: async () => {
        await onUpdated();
        void message.success('Đã cập nhật thông tin SKU.');
        onClose();
      },
      onError: (error) => {
        Object.entries(getApiFieldErrors(error)).forEach(([field, fieldMessage]) => {
          if (field in schema.fields) setError(field as keyof VariantEditValues, { message: fieldMessage });
        });
        void message.error(getApiErrorMessage(error, 'Không thể cập nhật SKU.'));
      },
    },
  });

  // Drawer giữ mount để có animation đóng; nạp lại react-hook-form mỗi khi mở cho SKU khác.
  useEffect(() => {
    if (!variant) return;
    reset(toVariantEditValues(variant));
  }, [reset, variant]);

  const submit = handleSubmit((values) => {
    if (!variant) return;
    // CONCURRENCY: gửi version SKU đã nạp để API trả 409 thay vì ghi đè bản sửa của người khác.
    update.mutate({ variantId: variant.id, data: toUpdateVariantDto(values, variant.version) });
  });

  return (
    <FormDrawer
      open={Boolean(variant)}
      title={`Sửa SKU — ${variant?.sku ?? ''}`}
      size="sm"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitting={update.isPending}
      submitText="Lưu thay đổi"
      isDirty={() => isDirty}
    >
      {/* CONTRACT: SKU và barcode do hệ thống sinh, bất biến ở admin — chỉ hiển thị, không gửi trong PATCH. */}
      <Descriptions bordered size="small" column={1} className="mb-4">
        <Descriptions.Item label="SKU">{variant?.sku}</Descriptions.Item>
        <Descriptions.Item label="Barcode">{variant?.barcode || '—'}</Descriptions.Item>
      </Descriptions>
      <Form layout="vertical">
        <FieldItem label="Tên biến thể" required error={errors.name}>
          <Controller name="name" control={control} render={({ field }) => <Input {...field} maxLength={255} />} />
        </FieldItem>
        <div className="grid grid-cols-2 gap-3">
          {VARIANT_OPTION_FIELDS.map(([name, label, placeholder]) => (
            <FieldItem key={name} label={label} error={errors[name]}>
              <Controller
                name={name}
                control={control}
                render={({ field }) => <Input {...field} value={field.value ?? ''} maxLength={64} placeholder={placeholder} />}
              />
            </FieldItem>
          ))}
          {VARIANT_DIMENSION_FIELDS.map(([name, label, min, scale]) => (
            <FieldItem key={name} label={label} required={name === 'weightGrams'} error={errors[name]}>
              <Controller
                name={name}
                control={control}
                render={({ field }) => (
                  <VariantNumberInput min={min} scale={scale} value={field.value} onBlur={field.onBlur} onChange={field.onChange} />
                )}
              />
            </FieldItem>
          ))}
        </div>
      </Form>
    </FormDrawer>
  );
}
