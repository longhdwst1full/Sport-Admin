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
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px 12px 28px; background: #fafafa; font: 16px/1.8 "Be Vietnam Pro", -apple-system, "Segoe UI", Roboto, sans-serif; color: #404040; word-wrap: break-word; }
  .card { max-width: 760px; margin: 0 auto; background: #fff; border: 1px solid #e5e5e5; border-radius: 16px; padding: 28px 32px 32px; box-shadow: 0 1px 2px rgba(0,0,0,.04); }
  .tag { display: inline-block; padding: 3px 12px; border-radius: 999px; background: #fafafa; border: 1px solid #d4d4d4; color: #171717; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
  .title { margin: 16px 0 0; font-size: 28px; line-height: 1.25; font-weight: 700; color: #171717; letter-spacing: -.01em; }
  .excerpt { margin: 18px 0 0; padding: 12px 16px; border-left: 4px solid #171717; border-radius: 0 12px 12px 0; background: #fafafa; font-size: 16px; font-weight: 500; color: #404040; }
  .cover { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; margin: 24px 0 0; border-radius: 16px; background: #f5f5f5; }
  .body { margin-top: 24px; }
  .body > :first-child { margin-top: 0; }
  .body h1, .body h2 { margin: 2em 0 .6em; padding-bottom: 8px; border-bottom: 1px solid #f5f5f5; font-size: 22px; line-height: 1.3; color: #171717; }
  .body h3, .body h4 { margin: 1.6em 0 .5em; font-size: 18px; line-height: 1.35; color: #171717; }
  .body p { margin: 0 0 1em; }
  .body img, .body video { display: block; max-width: 100%; height: auto; margin: 1.2em auto; border-radius: 12px; }
  .body figure { margin: 1.2em 0; } .body figcaption { text-align: center; font-size: 13px; color: #737373; }
  .body a { color: #d42a27; text-decoration: underline; text-underline-offset: 2px; }
  .body ul, .body ol { padding-left: 1.4em; margin: 0 0 1em; } .body li { margin: .3em 0; }
  .body blockquote { margin: 1.2em 0; padding: .6em 1.1em; border-left: 4px solid #d4d4d4; background: #fafafa; color: #525252; border-radius: 0 12px 12px 0; }
  .body table { border-collapse: collapse; width: 100%; margin: 1.2em 0; font-size: 14px; display: block; overflow-x: auto; }
  .body td, .body th { border: 1px solid #e5e5e5; padding: 8px 12px; } .body th { background: #fafafa; }
  @media (max-width: 560px) { .card { padding: 20px 16px 24px; } .title { font-size: 22px; } }
`;

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface PostPreviewMeta {
  title: string;
  excerpt?: string;
  coverUrl?: string;
  /** Nhãn loại bài (Tin tức, Chính sách…). */
  tag?: string;
}

/**
 * Tài liệu HTML mô phỏng trang bài viết trên storefront (thẻ trắng, tiêu đề, tóm tắt, ảnh bìa 16:9, nội dung) cho
 * khung xem trước (`<iframe sandbox="allow-same-origin" srcDoc>`).
 * SECURITY: nội dung CKEditor là HTML không tin cậy. Sandbox không có `allow-scripts` và CSP trong tài liệu chặn
 * mọi nguồn trừ ảnh/video https và style nội tuyến, nên `<script>`, `onerror=…` đều vô hiệu; `allow-same-origin`
 * chỉ để Admin đo chiều cao nội dung (không có script nào chạy được trong khung). Tiêu đề/tóm tắt/ảnh bìa được escape.
 */
export function buildPostPreviewDocument(bodyHtml: string, meta?: PostPreviewMeta): string {
  const cover = meta?.coverUrl ? toSafeExternalUrl(meta.coverUrl) : undefined;
  const head = meta
    ? [
        meta.tag ? `<span class="tag">${escapeHtml(meta.tag)}</span>` : '',
        `<h1 class="title">${escapeHtml(meta.title)}</h1>`,
        meta.excerpt ? `<div class="excerpt">${escapeHtml(meta.excerpt)}</div>` : '',
        cover ? `<img class="cover" src="${escapeHtml(cover)}" alt="">` : '',
      ].join('')
    : '';
  return [
    '<!doctype html><html lang="vi"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; media-src https:; style-src 'unsafe-inline'">`,
    '<base target="_blank">',
    `<style>${PREVIEW_STYLE}</style></head><body><article class="card">`,
    head,
    `<div class="body">${bodyHtml}</div>`,
    '</article></body></html>',
  ].join('');
}
