import { Empty, Typography } from 'antd';
import { useCallback, useRef, useState } from 'react';
import { htmlToPlainText } from '@/shared/utils/plain-text-html';
import { buildPostPreviewDocument } from '../model/post-preview';

interface PostContentPreviewProps {
  title: string;
  excerpt?: string;
  coverUrl?: string;
  body: string;
  /** Nhãn loại bài hiện trên thẻ (Tin tức, Chính sách…). */
  tag?: string;
  /** Bài chỉ mạng xã hội: `body` là caption chữ thuần, không phải HTML. */
  plainText: boolean;
}

const MIN_HEIGHT = 240;
const MAX_HEIGHT = 900;

/**
 * Xem trước bài như trang storefront: thẻ bài viết (tiêu đề, tóm tắt, ảnh bìa 16:9, nội dung) trong khung trình duyệt
 * thu nhỏ. HTML của bài chạy trong khung cách ly không có script (`buildPostPreviewDocument`); chiều cao khung theo
 * nội dung (tối đa 900px rồi cuộn). Caption mạng xã hội giữ xuống dòng.
 */
export function PostContentPreview({ title, excerpt, coverUrl, body, tag, plainText }: PostContentPreviewProps) {
  const text = htmlToPlainText(body);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(480);

  const fit = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;
    setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, doc.documentElement.scrollHeight)));
  }, []);

  if (!text && !body.trim()) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Bài chưa có nội dung" />;
  }
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-100 px-3 py-2" aria-hidden>
        <span className="size-2.5 rounded-full bg-red-300" />
        <span className="size-2.5 rounded-full bg-amber-300" />
        <span className="size-2.5 rounded-full bg-green-300" />
        <span className="ml-2 truncate rounded-md bg-white px-2 py-0.5 text-xs text-slate-400">
          Xem trước · giao diện trên website
        </span>
      </div>
      {plainText ? (
        <div className="bg-neutral-50 p-4">
          <Typography.Title level={5} className="!mb-2 !mt-0">
            {title}
          </Typography.Title>
          <p className="m-0 max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-700">
            {text}
          </p>
        </div>
      ) : (
        <iframe
          ref={frame}
          title={`Xem trước bài ${title}`}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          srcDoc={buildPostPreviewDocument(body, { title, excerpt, coverUrl, tag })}
          onLoad={fit}
          style={{ height }}
          className="block w-full border-0 bg-neutral-50"
        />
      )}
    </div>
  );
}
