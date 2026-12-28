/**
 * Phân biệt các SKU của cùng một sản phẩm ở màn kho: SKU là mã tự sinh nên chỉ nhìn mã thì không biết
 * đang nhập size/màu nào. Trường nào API chưa trả thì bỏ qua.
 *
 * UX: sản phẩm một biến thể thường đặt tên biến thể trùng tên sản phẩm. Truyền `productName` để bỏ phần
 * tên biến thể khi hai tên giống hệt (tên sản phẩm đã hiện ở dòng riêng cạnh nhãn này), tránh lặp dòng.
 */
export function VariantLabel({
  variantName,
  productName,
  color,
  size,
}: {
  variantName?: string;
  productName?: string;
  color?: string | null;
  size?: string | null;
}) {
  const sameAsProduct = !!variantName && !!productName && variantName.trim() === productName.trim();
  const text = [sameAsProduct ? undefined : variantName, color && `Màu: ${color}`, size && `Size: ${size}`].filter(Boolean).join(' · ');
  return text ? <div className="text-xs font-semibold text-slate-700">{text}</div> : null;
}
