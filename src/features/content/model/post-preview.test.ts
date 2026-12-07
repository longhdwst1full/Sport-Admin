import { describe, expect, it } from 'vitest';
import { buildPostPreviewDocument, websitePostUrl } from './post-preview';

describe('websitePostUrl', () => {
  const base = 'https://shop.example.com/';
  const post = { postType: 'NEWS', slug: 'huong-dan-chon-vot', isPublished: true };

  it('dựng link tin tức /news/<slug>, chính sách /chinh-sach/<slug>', () => {
    expect(websitePostUrl(post, base)).toBe('https://shop.example.com/news/huong-dan-chon-vot');
    expect(websitePostUrl({ ...post, postType: 'POLICY' }, base)).toBe('https://shop.example.com/chinh-sach/huong-dan-chon-vot');
  });

  it('không có link khi bài ẩn, bài chỉ mạng xã hội, thiếu slug hoặc chưa cấu hình/không phải http(s)', () => {
    expect(websitePostUrl({ ...post, isPublished: false }, base)).toBeUndefined();
    expect(websitePostUrl({ ...post, postType: 'SOCIAL' }, base)).toBeUndefined();
    expect(websitePostUrl({ ...post, slug: '' }, base)).toBeUndefined();
    expect(websitePostUrl(post, undefined)).toBeUndefined();
    expect(websitePostUrl(post, 'javascript:alert(1)')).toBeUndefined();
  });

  it('mã hoá slug để không thoát khỏi đường dẫn', () => {
    expect(websitePostUrl({ ...post, slug: 'a/../b?x=1' }, base)).toBe('https://shop.example.com/news/a%2F..%2Fb%3Fx%3D1');
  });
});

describe('buildPostPreviewDocument', () => {
  it('đặt CSP chặn mọi nguồn ngoài trừ ảnh/video https và giữ nguyên thân bài', () => {
    const html = buildPostPreviewDocument('<p>Xin chào</p><script>alert(1)</script>');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("img-src https: data:");
    expect(html).not.toMatch(/script-src/);
    expect(html).toContain('<p>Xin chào</p>');
  });

  it('dựng thẻ bài như storefront: escape tiêu đề/tóm tắt và chỉ nhận ảnh bìa https', () => {
    const html = buildPostPreviewDocument('<p>x</p>', {
      title: '<img src=x onerror=alert(1)>',
      excerpt: 'a & b',
      coverUrl: 'https://cdn.example.com/a.jpg',
      tag: 'Tin tức',
    });
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('a &amp; b');
    expect(html).toContain('class="cover" src="https://cdn.example.com/a.jpg"');
    expect(buildPostPreviewDocument('', { title: 't', coverUrl: 'javascript:alert(1)' })).not.toContain('class="cover"');
  });
});
