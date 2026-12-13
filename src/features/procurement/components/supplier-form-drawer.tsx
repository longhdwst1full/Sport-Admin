import { App, Form, Input } from 'antd';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListSuppliersQueryKey,
  useCreateSupplier,
  useUpdateSupplier,
} from '@/generated/api/procurement/procurement';
import type { CreateSupplierDto, SupplierDto } from '@/generated/api/procurement/procurement.schemas';
import { getApiErrorMessage } from '@/lib/api/error';
import { FormDrawer } from '@/foundation/overlay';

type SupplierForm = Omit<CreateSupplierDto, 'address'> & {
  /** Một ô địa chỉ duy nhất (số nhà, đường, phường, quận, tỉnh) thay cho bốn ô tách rời. */
  address?: string;
};

/** Ghép địa chỉ đã lưu (có thể còn tách phường/quận/tỉnh từ dữ liệu cũ) thành một chuỗi hiển thị. */
function formatAddress(address: SupplierDto['address']): string | undefined {
  const text = [address?.addressLine, address?.ward, address?.district, address?.province]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
  return text || undefined;
}

export function SupplierFormDrawer({
  open,
  editing,
  onClose,
  onCreated,
}: {
  open: boolean;
  editing?: SupplierDto;
  onClose: () => void;
  /** Tạo mới thành công: panel đóng form và về trang 1. */
  onCreated?: () => void;
}) {
  const [form] = Form.useForm<SupplierForm>();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const done = async (text: string, created = false) => {
    await queryClient.invalidateQueries({ queryKey: getListSuppliersQueryKey() });
    void message.success(text);
    form.resetFields();
    if (created && onCreated) onCreated();
    else onClose();
  };
  const failed = (error: unknown) => void message.error(getApiErrorMessage(error, 'Không lưu được nhà cung cấp.'));
  const create = useCreateSupplier({ mutation: { onSuccess: () => void done('Đã tạo nhà cung cấp.', true), onError: failed } });
  const update = useUpdateSupplier({ mutation: { onSuccess: () => void done('Đã cập nhật nhà cung cấp.'), onError: failed } });

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue(editing ? {
      code: editing.code,
      name: editing.name,
      taxCode: editing.taxCode ?? undefined,
      phone: editing.phone ?? undefined,
      email: editing.email ?? undefined,
      contactName: editing.contactName ?? undefined,
      note: editing.note ?? undefined,
      address: formatAddress(editing.address),
    } : { code: '', name: '' });
  }, [editing, form, open]);

  const submit = (values: SupplierForm) => {
    const text = values.address?.trim();
    // Không sửa ô địa chỉ thì giữ nguyên dữ liệu cũ (kể cả phần phường/quận/tỉnh đã tách riêng).
    const unchanged = editing && text === formatAddress(editing.address);
    const address = unchanged
      ? editing.address ?? undefined
      : text
        ? { addressLine: text, ward: null, district: null, province: null }
        : undefined;
    if (editing) {
      update.mutate({ id: editing.id, data: {
        expectedVersion: editing.version,
        name: values.name.trim(),
        taxCode: values.taxCode?.trim() || null,
        phone: values.phone?.trim() || null,
        email: values.email?.trim() || null,
        contactName: values.contactName?.trim() || null,
        note: values.note?.trim() || null,
        address: address ?? null,
      } });
      return;
    }
    create.mutate({ data: {
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      taxCode: values.taxCode?.trim() || undefined,
      phone: values.phone?.trim() || undefined,
      email: values.email?.trim() || undefined,
      contactName: values.contactName?.trim() || undefined,
      note: values.note?.trim() || undefined,
      address,
    } });
  };

  const pending = create.isPending || update.isPending;
  return (
    <FormDrawer
      title={editing ? `Sửa nhà cung cấp ${editing.code}` : 'Thêm nhà cung cấp'}
      open={open}
      onClose={onClose}
      onSubmit={() => form.submit()}
      submitting={pending}
      isDirty={() => form.isFieldsTouched()}
    >
      <Form form={form} layout="vertical" onFinish={submit} disabled={pending}>
        <div className="grid gap-x-4 md:grid-cols-2">
          <Form.Item name="code" label="Mã nhà cung cấp" rules={[{ required: true, message: 'Nhập mã nhà cung cấp' }, { pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*$/, message: 'Chỉ dùng chữ, số, _ và -' }]}>
            <Input disabled={Boolean(editing)} maxLength={40} />
          </Form.Item>
          <Form.Item name="name" label="Tên nhà cung cấp" rules={[{ required: true, whitespace: true, message: 'Nhập tên nhà cung cấp' }]}>
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item name="taxCode" label="Mã số thuế"><Input maxLength={32} /></Form.Item>
          <Form.Item name="contactName" label="Người liên hệ"><Input maxLength={255} /></Form.Item>
          <Form.Item name="phone" label="Số điện thoại"><Input maxLength={32} /></Form.Item>
          <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}><Input maxLength={255} /></Form.Item>
        </div>
        <Form.Item name="address" label="Địa chỉ" extra="Ghi đầy đủ: số nhà, đường, phường/xã, quận/huyện, tỉnh/thành.">
          <Input maxLength={255} placeholder="VD: 12 Nguyễn Văn Linh, P. Tân Phong, Quận 7, TP. Hồ Chí Minh" />
        </Form.Item>
        <Form.Item name="note" label="Ghi chú"><Input.TextArea rows={3} maxLength={2000} showCount /></Form.Item>
      </Form>
    </FormDrawer>
  );
}
