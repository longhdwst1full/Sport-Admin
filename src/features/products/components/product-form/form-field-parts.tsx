import { Form, InputNumber, type FormItemProps } from 'antd';

/** `Form.Item` nhận lỗi của react-hook-form; `help` riêng chỉ hiện khi ô không có lỗi. */
export function FieldItem({ error, help, ...props }: FormItemProps & { error?: { message?: string } }) {
  return <Form.Item {...props} validateStatus={error ? 'error' : undefined} help={error?.message ?? help} />;
}

/** Ô số nguyên của SKU (khối lượng, kích thước); xoá trắng thì về `undefined` thay vì `null`. */
export function VariantNumberInput({
  value,
  min,
  scale = 1,
  onBlur,
  onChange,
}: {
  /** Theo đơn vị lưu (g, mm); `min` cũng vậy. */
  value?: number;
  min: number;
  /** Số đơn vị lưu trong một đơn vị hiển thị: 10 khi nhập cm mà lưu mm, 1000 khi nhập kg mà lưu g. */
  scale?: number;
  onBlur: () => void;
  onChange: (value?: number) => void;
}) {
  return (
    <InputNumber
      className="!w-full"
      min={min / scale}
      precision={Math.round(Math.log10(scale))}
      // Nhận cả "12,5" và "12.5"; mặc định antd bỏ dấu phẩy, biến 12,5 thành 125.
      decimalSeparator=","
      value={value === undefined ? undefined : value / scale}
      onBlur={onBlur}
      onChange={(next) => onChange(next === null ? undefined : Math.round(next * scale))}
    />
  );
}
