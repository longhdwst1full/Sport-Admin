// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavigationItem } from '@/app/navigation/navigation.config';
import { layoutSlice } from '@/app/store/layout.slice';
import { NavigationTabs } from './navigation-tabs';

const navigationItems: NavigationItem[] = [
  { path: '/', label: 'Bảng điều khiển', group: 'overview', icon: null },
  { path: '/orders', label: 'Đơn hàng', group: 'sales', icon: null },
  { path: '/warehouse', label: 'Kho hàng', group: 'operations', icon: null },
];

function LocationProbe() {
  const { pathname } = useLocation();
  return <span data-testid="pathname">{pathname}</span>;
}

function renderTabs(initialPath = '/orders') {
  const store = configureStore({
    reducer: { layout: layoutSlice.reducer },
    preloadedState: {
      layout: {
        sidebarCollapsed: false,
        openTabs: [
          { path: '/', label: 'Bảng điều khiển' },
          { path: '/orders', label: 'Đơn hàng' },
          { path: '/warehouse', label: 'Kho hàng' },
        ],
        activePath: initialPath,
      },
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialPath]}>
        <NavigationTabs navigationItems={navigationItems} />
        <LocationProbe />
      </MemoryRouter>
    </Provider>,
  );
}

describe('NavigationTabs', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(cleanup);

  it('places the previous arrow on the left and the next arrow on the right of the tab list', () => {
    renderTabs('/orders');

    const prevButton = screen.getByRole('button', { name: 'Tab trước' });
    const tablist = screen.getByRole('tablist');
    const nextButton = screen.getByRole('button', { name: 'Tab sau' });
    const moreButton = screen.getByRole('button', { name: 'Danh sách tab & tùy chọn đóng tab' });

    expect(prevButton.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tablist.compareDocumentPosition(nextButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(nextButton.compareDocumentPosition(moreButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('navigates to adjacent tabs when clicking left and right arrows', () => {
    renderTabs('/orders');

    fireEvent.click(screen.getByRole('button', { name: 'Tab sau' }));
    expect(screen.getByTestId('pathname').textContent).toBe('/warehouse');

    fireEvent.click(screen.getByRole('button', { name: 'Tab trước' }));
    expect(screen.getByTestId('pathname').textContent).toBe('/orders');
  });
});
