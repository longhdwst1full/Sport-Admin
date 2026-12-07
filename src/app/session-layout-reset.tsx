import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { useAuth } from '@/core/auth/auth-context';
import { closeAllTabs } from '@/app/store/layout.slice';

/**
 * PRIVACY (AD-05): phiên vừa kết thúc (đăng xuất, hết phiên, token bị thu hồi) thì đóng mọi tab điều hướng. Saga lưu
 * layout bắt `closeAllTabs` nên bản trong `localStorage` cũng bị ghi đè — người dùng kế tiếp trên máy dùng chung không
 * thấy các màn người trước đã mở. Chỉ chạy khi chuyển từ đã đăng nhập sang chưa, không đụng lần tải đầu.
 */
export function SessionLayoutReset() {
  const { authenticated } = useAuth();
  const dispatch = useDispatch();
  const wasAuthenticated = useRef(authenticated);

  useEffect(() => {
    if (wasAuthenticated.current && !authenticated) dispatch(closeAllTabs());
    wasAuthenticated.current = authenticated;
  }, [authenticated, dispatch]);

  return null;
}
