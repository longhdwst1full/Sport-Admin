// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VariantLabel } from './variant-label';

afterEach(cleanup);

describe('VariantLabel', () => {
  it('ghép tên biến thể với màu và size', () => {
    const { container } = render(<VariantLabel variantName="Áo đen M" color="Đen" size="M" />);
    expect(container.textContent).toBe('Áo đen M · Màu: Đen · Size: M');
  });

  it('bỏ tên biến thể khi trùng tên sản phẩm để màn kho không lặp dòng', () => {
    const same = render(<VariantLabel variantName="Bàn bóng bàn 233" productName="Bàn bóng bàn 233" />);
    expect(same.container.firstChild).toBeNull();
    cleanup();
    // Màu/size vẫn hiện để phân biệt SKU; tên khác sản phẩm thì giữ nguyên.
    expect(render(<VariantLabel variantName="Bàn 233" productName="Bàn 233" color="Đỏ" />).container.textContent).toBe('Màu: Đỏ');
    cleanup();
    expect(render(<VariantLabel variantName="Bản lớn" productName="Bàn 233" />).container.textContent).toBe('Bản lớn');
  });

  it('bỏ trường trống, không có gì thì không vẽ', () => {
    expect(render(<VariantLabel variantName="Mặc định" color={null} />).container.textContent).toBe('Mặc định');
    cleanup();
    expect(render(<VariantLabel />).container.firstChild).toBeNull();
  });
});
