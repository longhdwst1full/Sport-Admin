import { Empty, Image, Typography } from 'antd';
import { IMAGE_FALLBACK_SRC } from '@/features/media';
import { htmlToPlainText } from '@/shared/utils/plain-text-html';
import { buildPostPreviewDocument } from '../model/post-preview';

interface PostContentPreviewProps {
  title: string;
  excerpt?: string;
  coverUrl?: string;
  body: string;
  /** Bài chỉ mạng xã hội: `body` là caption chữ thuần, không phải HTML. */
  plainText: boolean;
}

/**
 * Xem trước bài như người đọc thấy: ảnh bìa, tiêu đề, tóm tắt rồi nội dung. HTML của bài chạy trong khung cách ly
 * (`sandbox=""`), không dùng `dangerouslySetInnerHTML` trong origin Admin. Caption mạng xã hội giữ xuống dòng.
 */
export function PostContentPreview({ title, excerpt, coverUrl, body, plainText }: PostContentPreviewProps) {
  const text = htmlToPlainText(body);
  if (!text && !body.trim()) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Bài chưa có nội dung" />;
  }
  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {coverUrl && (
        <Image
          fallback={IMAGE_FALLBACK_SRC}
          src={coverUrl}
          alt=""
          width="100%"
          height={180}
          className="object-cover"
          wrapperClassName="block w-full"
          preview={{ mask: 'Xem ảnh bìa' }}
        />
      )}
      <header className="border-b border-slate-100 px-5 pb-3 pt-4">
        <Typography.Title level={4} className="!mb-1 !mt-0">
          {title}
        </Typography.Title>
        {excerpt && !plainText && (
          <Typography.Paragraph type="secondary" className="!mb-0 text-sm">
            {excerpt}
          </Typography.Paragraph>
        )}
      </header>
      {plainText ? (
        <p className="m-0 max-h-[420px] overflow-auto whitespace-pre-wrap px-5 py-4 text-sm leading-relaxed text-slate-700">
          {text}
        </p>
      ) : (
        <iframe
          title={`Xem trước bài ${title}`}
          sandbox=""
          srcDoc={buildPostPreviewDocument(body)}
          className="block h-[420px] w-full border-0 bg-white"
        />
      )}
    </article>
  );
}
