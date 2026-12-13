/**
 * Phân biệt các SKU của cùng một sản phẩm ở màn kho: SKU là mã tự sinh nên chỉ nhìn mã thì không biết
 * đang nhập size/màu nào. Trường nào API chưa trả thì bỏ qua.
 */
export function VariantLabel({
  variantName,
  color,
  size,
}: {
  variantName?: string;
  color?: string | null;
  size?: string | null;
}) {
  const text = [variantName, color && `Màu: ${color}`, size && `Size: ${size}`].filter(Boolean).join(' · ');
  return text ? <div className="text-xs font-semibold text-slate-700">{text}</div> : null;
}
