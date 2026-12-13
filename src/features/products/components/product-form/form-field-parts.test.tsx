// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VariantNumberInput } from './form-field-parts';

afterEach(cleanup);

const type = (text: string) => fireEvent.change(screen.getByRole('spinbutton'), { target: { value: text } });

describe('VariantNumberInput nhập cm, lưu mm', () => {
  it('hiện giá trị mm đang lưu theo cm', () => {
    render(<VariantNumberInput min={1} scale={10} value={125} onBlur={vi.fn()} onChange={vi.fn()} />);
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('12,5');
  });

  it.each(['12,5', '12.5'])('gõ %s cm thì trả 125 mm', (text) => {
    const onChange = vi.fn();
    render(<VariantNumberInput min={1} scale={10} onBlur={vi.fn()} onChange={onChange} />);
    type(text);
    expect(onChange).toHaveBeenLastCalledWith(125);
  });

  it('xoá trắng thì bỏ giá trị', () => {
    const onChange = vi.fn();
    render(<VariantNumberInput min={1} scale={10} value={125} onBlur={vi.fn()} onChange={onChange} />);
    type('');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
