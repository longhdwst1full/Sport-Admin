import { AnyContentPostType } from '@/generated/api/content/content.schemas';
import { toSafeExternalUrl } from '@/shared/utils/safe-url';

/**
 * Địa chỉ bài trên website (storefront): bài chính sách ở `/chinh-sach/<slug>`, còn lại `/news/<slug>`; bài chỉ
 * mạng xã hội không lên web. Không cấu hình `VITE_STOREFRONT_URL` thì không có link (không đoán domain).
 */
export function websitePostUrl(
  post: { postType: string; slug: string; isPublished: boolean },
  baseUrl: string | undefined,
): string | undefined {
  if (post.postType === AnyContentPostType.SOCIAL || !post.isPublished || !post.slug) return undefined;
  const base = toSafeExternalUrl(baseUrl);
  if (!base) return undefined;
  const section = post.postType === AnyContentPostType.POLICY ? 'chinh-sach' : 'news';
  return `${base.replace(/\/+$/, '')}/${section}/${encodeURIComponent(post.slug)}`;
}

const PREVIEW_STYLE = `
  :root { color-scheme: light; }
  body { margin: 0; padding: 20px 24px; font: 15px/1.7 -apple-system, "Segoe UI", Roboto, sans-serif; color: #1e293b; word-wrap: break-word; }
  h1, h2, h3, h4 { line-height: 1.3; color: #0f172a; margin: 1.4em 0 .5em; }
  h1 { font-size: 1.6em; } h2 { font-size: 1.35em; } h3 { font-size: 1.15em; }
  p { margin: 0 0 1em; }
  img, video { max-width: 100%; height: auto; border-radius: 8px; }
  a { color: #2563eb; }
  ul, ol { padding-left: 1.4em; margin: 0 0 1em; }
  blockquote { margin: 1em 0; padding: .4em 1em; border-left: 4px solid #cbd5e1; color: #475569; background: #f8fafc; }
  table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  td, th { border: 1px solid #e2e8f0; padding: 6px 10px; }
  body > :first-child { margin-top: 0; }
`;

/**
 * Tài liệu HTML cho khung xem trước (`<iframe sandbox="" srcDoc>`).
 * SECURITY: nội dung CKEditor là HTML không tin cậy. `sandbox=""` chặn script/form/điều hướng top; CSP trong tài
 * liệu chặn thêm mọi nguồn trừ ảnh/video https và style nội tuyến, nên thẻ `<script>`, `onerror=…` đều vô hiệu.
 */
export function buildPostPreviewDocument(bodyHtml: string): string {
  return [
    '<!doctype html><html lang="vi"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; media-src https:; style-src 'unsafe-inline'">`,
    '<base target="_blank">',
    `<style>${PREVIEW_STYLE}</style></head><body>`,
    bodyHtml,
    '</body></html>',
  ].join('');
}
