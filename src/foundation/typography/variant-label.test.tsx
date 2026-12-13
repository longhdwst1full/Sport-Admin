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

  it('bỏ trường trống, không có gì thì không vẽ', () => {
    expect(render(<VariantLabel variantName="Mặc định" color={null} />).container.textContent).toBe('Mặc định');
    cleanup();
    expect(render(<VariantLabel />).container.firstChild).toBeNull();
  });
});
