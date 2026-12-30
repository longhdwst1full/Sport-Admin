import {
  BarChartOutlined,
  GlobalOutlined,
  PlusOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { App, Button, Dropdown, Segmented, Tabs, Tooltip } from 'antd';
import { lazy, Suspense, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCan } from '@/core/auth/permissions';
import { QueryErrorAlert } from '@/foundation/feedback/query-error-alert';
import { DetailSkeleton } from '@/foundation/feedback/page-skeleton';
import { PageTransition } from '@/foundation/layout/page-transition';
import { ManagementPage } from '@/foundation/management';
import { AdminTable, RefreshButton } from '@/foundation/table';
import type { SocialPostSummaryDto } from '@/generated/api/content/content.schemas';
import { ContentPostFilters } from '../components/content-post-filters';
import { FacebookSettingsHint } from '../components/facebook-settings-hint';
import { SocialActionModal } from '../components/social-action-modal';
import { SocialPostDetailDrawer } from '../components/social-post-detail-drawer';
import { SocialPostEditorDrawer, type SocialEditorTarget } from '../components/social-post-editor-drawer';
import { SocialSyncButton } from '../components/social-sync-button';
import { TikTokAccountCard } from '../components/tiktok-account-card';
import { FacebookAccountCard } from '../components/facebook-account-card';
import {
  CONTENT_TAB,
  contentTabs,
  isSocialChannelEnabled,
  SOCIAL_CHANNEL,
  SOCIAL_PERMISSION,
  socialChannelLabels,
  TIKTOK_DISABLED_HINT,
  TIKTOK_ENABLED,
} from '../constants/social.constants';
import { useContentPostColumns } from '../hooks/use-content-post-columns';
import { CONTENT_PAGE_SIZE, useContentPosts } from '../hooks/use-content-posts';
import { usePurgeSocialPost } from '../hooks/use-purge-social-post';
import { isFacebookNotConfigured } from '../model/social-command-error';

const ContentEditorDrawer = lazy(() =>
  import('../components/content-editor-drawer').then((module) => ({ default: module.ContentEditorDrawer })),
);

const ALL_CHANNELS = 'all';

/** "Tất cả kênh" + từng kênh; kênh chưa nối API (TikTok) bị khoá kèm tooltip. */
const channelFilterOptions = [
  { value: ALL_CHANNELS, label: 'Tất cả kênh' },
  ...Object.values(SOCIAL_CHANNEL).map((channel) =>
    isSocialChannelEnabled(channel)
      ? { value: channel, label: socialChannelLabels[channel] }
      : {
          value: channel,
          disabled: true,
          label: (
            <Tooltip title={TIKTOK_DISABLED_HINT}>
              <span>{socialChannelLabels[channel]}</span>
            </Tooltip>
          ),
        },
  ),
];

const CREATE_MENU = {
  website: { key: 'website', icon: <GlobalOutlined />, label: 'Bài viết website' },
  social: { key: 'social', icon: <ShareAltOutlined />, label: 'Bài chỉ đăng mạng xã hội' },
};

/**
 * Màn bài viết: tab "Tất cả" (bài website + bài chỉ Facebook) và "Mạng xã hội" (bài có bản đăng mạng xã hội,
 * lọc thêm theo kênh). Tab và bộ lọc nằm trên URL (`?tab=facebook` cũ được đổi sang `social`); ô tìm kiếm
 * debounce. Phân trang/lọc chạy ở server (`listAdminSocialPosts`, xem `useContentPosts`).
 * Hành động trên bài website (sửa, ẩn/hiện, lưu trữ) ở hàng; lệnh Facebook/TikTok nằm ở drawer chi tiết
 * (kèm modal xác nhận đăng/hẹn giờ).
 */
export function ContentPage() {
  const navigate = useNavigate();
  const posts = useContentPosts();
  const { filters, updateParams, search, list, visibility, archive } = posts;
  const [websiteEditor, setWebsiteEditor] = useState<{ open: boolean; post?: SocialPostSummaryDto }>({ open: false });
  const [socialEditor, setSocialEditor] = useState<SocialEditorTarget>();
  const [detailId, setDetailId] = useState<string>();
  const [socialDeleteRow, setSocialDeleteRow] = useState<SocialPostSummaryDto>();
  const canManageWebsite = useCan('cms.content.manage');
  const canManageSocial = useCan(SOCIAL_PERMISSION.MANAGE);
  const [showAccounts, setShowAccounts] = useState(false);
  const canPublishSocial = useCan(SOCIAL_PERMISSION.PUBLISH);
  const socialTab = filters.tab === CONTENT_TAB.SOCIAL;

  const { mutate: mutateVisibility } = visibility;
  const { mutate: mutateArchive } = archive;
  const { message } = App.useApp();
  const purge = usePurgeSocialPost();
  const { mutate: mutatePurge } = purge;
  const purgeSocial = useCallback(
    (row: SocialPostSummaryDto) =>
      mutatePurge(
        { id: row.id, version: row.version },
        {
          onSuccess: () => void message.success('Đã xoá hẳn bài viết.'),
          onError: () => void message.error('Không thể xoá bài viết.'),
        },
      ),
    [mutatePurge, message],
  );
  const toggleVisibility = useCallback(
    (row: SocialPostSummaryDto, next: boolean) => mutateVisibility({ row, next }),
    [mutateVisibility],
  );
  const archivePost = useCallback(
    (row: SocialPostSummaryDto) =>
      mutateArchive({ id: row.id, data: { expectedVersion: row.version, reason: 'Xoá theo yêu cầu quản trị' } }),
    [mutateArchive],
  );
  const openWebsiteEditor = useCallback((post: SocialPostSummaryDto) => setWebsiteEditor({ open: true, post }), []);

  const columns = useContentPostColumns({
    canManageWebsite,
    canManageSocial,
    canPublishSocial,
    openDetail: setDetailId,
    openSocialEditor: setSocialEditor,
    openWebsiteEditor,
    deleteSocial: setSocialDeleteRow,
    purgeSocial,
    purgingId: purge.isPending ? purge.variables?.id : undefined,
    toggleVisibility,
    archive: archivePost,
    togglingId: visibility.isPending ? visibility.variables?.row.id : undefined,
    archivingId: archive.isPending ? archive.variables?.id : undefined,
  });

  const createItems = [
    ...(canManageWebsite ? [CREATE_MENU.website] : []),
    ...(canManageSocial ? [CREATE_MENU.social] : []),
  ];

  return (
    <PageTransition>
      <ManagementPage
        eyebrow="Nội dung CMS"
        title="Bài viết & Tin tức"
        description="Soạn và quản lý bài viết trên website, cùng bài đăng Facebook Page và TikTok."
        actions={
          <div className="flex flex-wrap gap-2">
            <RefreshButton onRefresh={list.refetch} loading={list.isFetching} />
            {socialTab && (
              <Button icon={<BarChartOutlined />} onClick={() => navigate('/social-dashboard')}>
                Xem thông số
              </Button>
            )}
            {socialTab && <SocialSyncButton />}
            {createItems.length > 0 && (
              <Dropdown
                menu={{
                  items: createItems,
                  onClick: ({ key }) => {
                    if (key === CREATE_MENU.website.key) setWebsiteEditor({ open: true });
                    else setSocialEditor({ mode: 'createSocial' });
                  },
                }}
              >
                <Button type="primary" icon={<PlusOutlined />}>
                  Soạn bài viết
                </Button>
              </Dropdown>
            )}
          </div>
        }
        filters={
          <ContentPostFilters
            filters={filters}
            search={search.value}
            onSearchChange={search.setValue}
            onChange={updateParams}
          />
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Tabs
            activeKey={filters.tab}
            items={contentTabs}
            onChange={(key) => updateParams({ tab: key === CONTENT_TAB.ALL ? undefined : key, channel: undefined })}
            className="min-w-0"
          />
          {socialTab && (
            <div role="group" aria-label="Lọc theo kênh" className="max-w-full overflow-x-auto">
              <Segmented
                size="small"
                value={filters.channel ?? ALL_CHANNELS}
                options={channelFilterOptions}
                onChange={(value) => updateParams({ channel: value === ALL_CHANNELS ? undefined : String(value) })}
              />
            </div>
          )}
        </div>
        {socialTab && canManageSocial && (
          <div className="mb-2 flex justify-end">
            <Button type="link" size="small" onClick={() => setShowAccounts((shown) => !shown)}>
              {showAccounts ? 'Ẩn tài khoản kết nối' : 'Xem tài khoản kết nối'}
            </Button>
          </div>
        )}
        {socialTab && canManageSocial && <FacebookAccountCard showWhenHealthy={showAccounts} />}
        {socialTab && TIKTOK_ENABLED && canManageSocial && <TikTokAccountCard showWhenHealthy={showAccounts} />}
        {isFacebookNotConfigured(list.error) && <FacebookSettingsHint />}
        {list.isError && !isFacebookNotConfigured(list.error) && (
          <QueryErrorAlert error={list.error} message="Không tải được danh sách bài viết" retry={() => void list.refetch()} />
        )}
        <AdminTable
          rowKey="id"
          loading={list.isLoading}
          dataSource={posts.rows}
          scroll={{ x: TIKTOK_ENABLED ? 1580 : 1370 }}
          locale={{ emptyText: 'Chưa có bài viết phù hợp bộ lọc.' }}
          pagination={{
            current: posts.page,
            pageSize: CONTENT_PAGE_SIZE,
            total: posts.total,
            showSizeChanger: false,
            showTotal: (value) => `${value} bài viết`,
            onChange: posts.setPage,
          }}
          columns={columns}
        />

        {websiteEditor.open && (
          <Suspense fallback={<DetailSkeleton />}>
            <ContentEditorDrawer
              open={websiteEditor.open}
              editing={websiteEditor.post}
              onClose={() => setWebsiteEditor({ open: false })}
              onCreated={() => posts.setPage(1)}
            />
          </Suspense>
        )}
        {socialEditor && (
          <SocialPostEditorDrawer
            target={socialEditor}
            onClose={() => setSocialEditor(undefined)}
            onCreated={() => posts.setPage(1)}
          />
        )}
        {detailId && <SocialPostDetailDrawer postId={detailId} onClose={() => setDetailId(undefined)} />}
        <SocialActionModal
          post={socialDeleteRow}
          action={socialDeleteRow ? 'delete' : undefined}
          onClose={() => setSocialDeleteRow(undefined)}
        />
      </ManagementPage>
    </PageTransition>
  );
}
