import React from 'react';
import ReactDOM from 'react-dom/client';
import { SpeedInsights } from '@vercel/speed-insights/react';
// Thân chữ: Be Vietnam Pro 400-700, subset latin + vietnamese, chỉ woff2 (xem fonts.css).
import './fonts.css';
import { App } from './app/app';
import { Providers } from './app/providers';
import 'antd/dist/reset.css';
import './styles.css';

// Sau mỗi lần deploy, tab đang mở còn trỏ tới chunk cũ đã bị xoá: tải lại MỘT lần để lấy bản mới thay vì
// rơi vào màn lỗi. Cờ sessionStorage: mỗi tab chỉ tự tải lại MỘT lần, không lặp nếu chunk vẫn lỗi.
// Cờ được xoá khi trang đã chạy ổn 15 giây, nếu không tab mở lâu sẽ không tự tải lại ở lần deploy kế tiếp.
const PRELOAD_RELOAD_KEY = 'dctd-admin:preload-reload';
window.setTimeout(() => {
  try {
    sessionStorage.removeItem(PRELOAD_RELOAD_KEY);
  } catch {
    // sessionStorage không dùng được: bỏ qua, chỉ mất tự tải lại ở lần sau.
  }
}, 15_000);
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (sessionStorage.getItem(PRELOAD_RELOAD_KEY)) return;
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1');
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Providers>
      <App />
      {import.meta.env.PROD ? <SpeedInsights /> : null}
    </Providers>
  </React.StrictMode>,
);
