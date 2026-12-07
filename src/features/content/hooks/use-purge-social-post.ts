import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  deleteAdminFacebookPost,
  getGetAdminSocialPostQueryKey,
  getListAdminPostsQueryKey,
  getListAdminSocialPostsQueryKey,
} from '@/generated/api/content/content';

/**
 * Xoá hẳn bài mạng xã hội không còn bản đăng nào (Facebook null/DELETED, không có TikTok sống): bài mồ côi còn trong
 * danh sách. API `delete` ở trạng thái này là NOOP rồi xoá dòng bài gốc (`deletePermanently`); không gọi Facebook.
 * IDEMPOTENCY: một key mới mỗi lần bấm; replay do API tự nhận qua audit.
 */
export function usePurgeSocialPost() {
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      deleteAdminFacebookPost(
        id,
        { expectedVersion: version, reason: 'Dọn bài mạng xã hội không còn bản đăng' },
        { headers: { 'Idempotency-Key': crypto.randomUUID() } },
      ),
    onSuccess: async (_data, { id }) => {
      // CACHE: không còn chi tiết để refetch; làm mới cả danh sách mạng xã hội và danh sách bài viết.
      queryClient.removeQueries({ queryKey: getGetAdminSocialPostQueryKey(id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListAdminSocialPostsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAdminPostsQueryKey() }),
      ]);
    },
  });
}
