import { useState } from 'react';
import { ExportOutlined } from '@ant-design/icons';
import { Alert, Button, Descriptions, Empty, Image, Statistic, Tag, Typography } from 'antd';
import { useCan } from '@/core/auth/permissions';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { StatusTag } from '@/foundation/management';
import { DetailDrawer } from '@/foundation/overlay';
import { RefreshButton } from '@/foundation/table';
import { useGetAdminSocialPost } from '@/generated/api/content/content';
import { AnyContentPostType, FacebookPublicationStatus, SocialMediaDtoKind } from '@/generated/api/content/content.schemas';
import { formatDateTime } from '@/lib/format/datetime';
import {
  fbOriginLabels,
  fbPublishTypeLabels,
  fbStatusPresentation,
  postTypeLabels,
  SOCIAL_CHANNEL,
  SOCIAL_PERMISSION,
  type SocialChannel,
  TIKTOK_ENABLED,
  WEBSITE_VISIBILITY,
  websiteVisibilityPresentation,
} from '../constants/social.constants';
import { SOCIAL_ACTION_BUTTON } from '../constants/social-action-buttons';
import {
  availableSocialActions,
  availableTikTokActions,
  type SocialAction,
  type TikTokAction,
} from '../model/social-actions.policy';
import { websitePostUrl } from '../model/post-preview';
import { socialCommandErrorMessage } from '../model/social-command-error';
import { FacebookPermalink, FacebookVideoProcessingTag } from './facebook-publication-badges';
import { PostContentPreview } from './post-content-preview';
import { SocialActionModal, type SocialModalAction } from './social-action-modal';
import { SocialPostEditorDrawer, type SocialEditorTarget } from './social-post-editor-drawer';
import { TikTokPublicationSection } from './tiktok-publication-section';
import { SocialVideoPreview } from './social-video-preview';
import { IMAGE_FALLBACK_SRC } from '@/features/media';

// CONFIG: domain storefront để dựng link "Xem trên website"; trống thì ẩn link (không đoán domain).
const STOREFRONT_URL = import.meta.env.VITE_STOREFRONT_URL;

const metricValue = (value: number | null | undefined) => (value == null ? '—' : value);

/**
 * Chi tiết bài + bản đăng Facebook và TikTok: media, chỉ số, lỗi gần nhất và mọi lệnh khả dụng theo từng kênh.
 * PERMISSION: nút theo `social.post.manage`/`social.post.publish`. "Duyệt là đăng" (D97, 2026-10-03): không
 * maker-checker, người có quyền đăng đăng thẳng từ nháp.
 */
export function SocialPostDetailDrawer({ postId, onClose }: { postId: string; onClose: () => void }) {
  const canManage = useCan(SOCIAL_PERMISSION.MANAGE);
  const canPublish = useCan(SOCIAL_PERMISSION.PUBLISH);
  const detail = useGetAdminSocialPost(postId, {
    query: {
      retry: false,
      // Chỉ theo dõi khi có việc đang chạy; dừng polling khi thành công/thất bại. Refetch không kích hoạt đăng lại.
      refetchInterval: (query) => {
        const post = query.state.data;
        return [post?.facebook?.status, post?.tiktok?.status].some(
          (status) => status === FacebookPublicationStatus.PUBLISHING || status === FacebookPublicationStatus.UNCERTAIN,
        ) ? 10_000 : false;
      },
      refetchIntervalInBackground: false,
    },
  });
  const post = detail.data;
  const facebook = post?.facebook;
  const permalinkUrl = facebook?.permalinkUrl;
  const websiteUrl = post ? websitePostUrl(post, STOREFRONT_URL) : undefined;
  const videoProcessing = facebook?.videoProcessing === true;
  const [pending, setPending] = useState<{ channel: SocialChannel; action: SocialModalAction }>();
  const [editor, setEditor] = useState<SocialEditorTarget>();

  const actions = post
    ? availableSocialActions({
        postType: post.postType,
        postStatus: post.status,
        fbStatus: facebook?.status ?? null,
        canManage,
        canPublish,
      })
        // UX (owner 2026-12-07): bài website chưa có bản Facebook thì không hiện nút tạo bản nháp Facebook ở chi tiết.
        .filter(({ action }) => !(action === 'createDraft' && post.postType !== AnyContentPostType.SOCIAL))
    : [];

  const tiktokActions =
    post && TIKTOK_ENABLED
      ? availableTikTokActions({
          postType: post.postType,
          postStatus: post.status,
          tiktokStatus: post.tiktok?.status ?? null,
          canManage,
          canPublish,
        })
      : [];

  const runAction = (action: SocialAction | TikTokAction, channel: SocialChannel = SOCIAL_CHANNEL.FACEBOOK) => {
    if (!post) return;
    if (action === 'createDraft') {
      setEditor({
        mode: 'createDraft',
        channel,
        postId: post.id,
        version: post.version,
        title: post.title,
        postType: post.postType,
      });
    } else if (action === 'editDraft') setEditor({ mode: 'updateDraft', channel, postId: post.id });
    else setPending({ channel, action });
  };

  return (
    <DetailDrawer
      title={post ? post.title : 'Chi tiết bài viết'}
      size="md"
      open
      onClose={onClose}
      actions={<RefreshButton onRefresh={detail.refetch} loading={detail.isFetching} />}
      loading={!post}
      // Lỗi tải lần đầu thay cả nội dung; lỗi khi tải lại vẫn giữ dữ liệu cũ kèm cảnh báo bên dưới.
      error={post ? undefined : detail.error ?? undefined}
      onRetry={() => void detail.refetch()}
    >
      {post && (
        <>
          {detail.isError && (
            <QueryErrorAlert
              error={detail.error}
              message="Không tải lại được bài viết"
              description={socialCommandErrorMessage(detail.error)}
              retry={() => void detail.refetch()}
            />
          )}
          {actions.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {actions.map(({ action }) => {
                const button = SOCIAL_ACTION_BUTTON[action];
                // Video đang xử lý: hệ thống tự đối soát, nút Đối soát vẫn dùng được nhưng không là hành động chính.
                const primary = button.primary && !(action === 'reconcile' && videoProcessing);
                return (
                  <Button
                    key={action}
                    icon={button.icon}
                    danger={button.danger}
                    type={primary ? 'primary' : 'default'}
                    onClick={() => runAction(action)}
                  >
                    {button.label}
                  </Button>
                );
              })}
            </div>
          )}

          {facebook?.status === FacebookPublicationStatus.UNCERTAIN && videoProcessing && (
            <Alert
              className="mb-3"
              type="info"
              showIcon
              message="Facebook đang xử lý video"
              description="Hệ thống tự cập nhật khi Facebook xử lý xong. Có thể bấm Đối soát; không đăng lại để tránh bài trùng."
            />
          )}
          {facebook?.status === FacebookPublicationStatus.UNCERTAIN && !videoProcessing && (
            <Alert
              className="mb-3"
              type="warning"
              showIcon
              message="Chưa rõ bài đã lên Facebook hay chưa"
              description="Lần gọi Facebook bị gián đoạn. Đối soát với Page trước; không đăng lại để tránh bài trùng."
            />
          )}
          {facebook?.status === FacebookPublicationStatus.PUBLISHING && (
            <Alert className="mb-3" type="info" showIcon message="Đang gửi bài lên Facebook" description="Tải lại sau ít phút để xem kết quả." />
          )}
          {/* `lastError` mang mã `VIDEO_PROCESSING:` khi video còn đang xử lý: không phải lỗi thật. */}
          {facebook?.lastError && !videoProcessing && (
            <Alert className="mb-3" type="error" showIcon message="Lỗi gần nhất từ Facebook" description={facebook.lastError} />
          )}

          <Descriptions size="small" column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2, xxl: 2 }} bordered className="mb-4">
            <Descriptions.Item label="Loại bài">{postTypeLabels[post.postType]}</Descriptions.Item>
            <Descriptions.Item label="Website">
              {/* Khớp cột "Website" ở danh sách: bài chỉ mạng xã hội không bao giờ lên web. */}
              {post.postType === AnyContentPostType.SOCIAL ? (
                <span className="text-xs text-slate-400">Không đăng web</span>
              ) : (
                <StatusTag
                  status={post.isPublished ? WEBSITE_VISIBILITY.VISIBLE : WEBSITE_VISIBILITY.HIDDEN}
                  presentations={websiteVisibilityPresentation}
                />
              )}
            </Descriptions.Item>
            {(websiteUrl || permalinkUrl) && (
              <Descriptions.Item label="Liên kết" span={2}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {websiteUrl && (
                    <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="text-xs">
                      <ExportOutlined /> Xem trên website
                    </a>
                  )}
                  {permalinkUrl && <FacebookPermalink url={permalinkUrl} />}
                </div>
              </Descriptions.Item>
            )}
            {facebook ? (
              <>
                <Descriptions.Item label="Facebook">
                  <div className="flex flex-wrap items-center gap-2">
                    {videoProcessing ? (
                      <FacebookVideoProcessingTag />
                    ) : (
                      <StatusTag status={facebook.status} presentations={fbStatusPresentation} />
                    )}
                    {permalinkUrl && <FacebookPermalink url={permalinkUrl} />}
                  </div>
                </Descriptions.Item>
                <Descriptions.Item label="Loại đăng">{fbPublishTypeLabels[facebook.publishType]}</Descriptions.Item>
                <Descriptions.Item label="Nguồn">{fbOriginLabels[facebook.origin]}</Descriptions.Item>
                <Descriptions.Item label="Người gửi duyệt">{facebook.submittedBy?.displayName ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={facebook.status === FacebookPublicationStatus.SCHEDULED ? 'Giờ hẹn' : 'Giờ đăng'}>
                  {facebook.publishAt ? formatDateTime(facebook.publishAt) : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="ID bài Facebook">
                  <span className="font-mono text-xs">{facebook.postId ?? '—'}</span>
                </Descriptions.Item>
              </>
            ) : (
              <Descriptions.Item label="Facebook" span={2}>
                Chưa đăng Facebook
              </Descriptions.Item>
            )}
          </Descriptions>

          {facebook && (
            <>
              <Typography.Title level={5}>Chỉ số Facebook</Typography.Title>
              <div className="mb-1 grid grid-cols-2 gap-3">
                <Statistic title="Lượt tiếp cận (reach)" value={metricValue(facebook.metrics.reach)} />
                <Statistic title="Tương tác (cảm xúc + bình luận + chia sẻ)" value={metricValue(facebook.metrics.engagements)} />
              </div>
              <div className="mb-1 mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Statistic title="Cảm xúc" value={metricValue(facebook.metrics.likes)} />
                <Statistic title="Bình luận" value={metricValue(facebook.metrics.comments)} />
                <Statistic title="Chia sẻ" value={metricValue(facebook.metrics.shares)} />
                <Statistic title="Lượt xem video" value={metricValue(facebook.metrics.views)} />
              </div>
              <Typography.Paragraph type="secondary" className="text-xs">
                "—" = Meta không trả chỉ số hoặc chưa đồng bộ; job đồng bộ định kỳ cập nhật chỉ số.
                {facebook.metrics.syncedAt ? ` Đồng bộ lúc ${formatDateTime(facebook.metrics.syncedAt)}.` : ''}
              </Typography.Paragraph>

              <Typography.Title level={5}>Ảnh / video ({facebook.media.length})</Typography.Title>
              {facebook.media.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không kèm media" />
              ) : (
                <div className="mb-4 flex flex-wrap gap-3">
                  {facebook.media.map((item) => (
                    <div key={item.id} className="relative overflow-hidden rounded-xl border border-slate-200">
                      {item.url && item.kind === SocialMediaDtoKind.VIDEO ? (
                        <SocialVideoPreview
                          assetId={item.id}
                          videoUrl={item.url}
                          posterUrl={item.thumbnailUrl}
                          title="Xem lại video Facebook"
                          publishedUrl={permalinkUrl}
                        />
                      ) : item.url ? (
                        <Image
                          fallback={IMAGE_FALLBACK_SRC}
                          width={92}
                          height={92}
                          loading="lazy"
                          src={item.thumbnailUrl ?? item.url}
                          alt=""
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-[92px] w-[92px] items-center justify-center text-[11px] text-slate-400">Đã gỡ</div>
                      )}
                      {!item.active && (
                        <Tag color="red" className="absolute bottom-1 left-1 !m-0">
                          Không dùng được
                        </Tag>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {TIKTOK_ENABLED && (
            <TikTokPublicationSection
              post={post}
              actions={tiktokActions}
              onAction={(action) => runAction(action, SOCIAL_CHANNEL.TIKTOK)}
            />
          )}

          <Typography.Title level={5}>Xem trước</Typography.Title>
          <div className="mb-3">
            <PostContentPreview
              title={post.title}
              excerpt={post.excerpt}
              coverUrl={post.coverUrl}
              body={post.body}
              tag={postTypeLabels[post.postType]}
              plainText={post.postType === AnyContentPostType.SOCIAL}
            />
          </div>
          <Typography.Paragraph type="secondary" className="text-xs">
            Cập nhật lần cuối {formatDateTime(post.updatedAt)}
          </Typography.Paragraph>
          <SocialActionModal
            post={post}
            onDeleted={onClose}
            action={pending?.action}
            channel={pending?.channel}
            onClose={() => setPending(undefined)}
          />
          {editor && <SocialPostEditorDrawer target={editor} onClose={() => setEditor(undefined)} />}
        </>
      )}
    </DetailDrawer>
  );
}
