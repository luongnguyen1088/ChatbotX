import { db, eq } from "@chatbotx.io/database/client"
import {
  savedReplyModel,
  tagModel,
  workspaceModel,
} from "@chatbotx.io/database/schema"
import { invalidateCacheByTags } from "@chatbotx.io/redis"

const STARTER_TAGS = [
  ["Chưa chốt", "#F59E0B"],
  ["Đã báo giá", "#3B82F6"],
  ["Chờ chuyển khoản", "#8B5CF6"],
  ["Đã chốt đơn", "#10B981"],
  ["Khách VIP", "#EC4899"],
  ["Cần gọi lại", "#EF4444"],
  ["Bom hàng", "#6B7280"],
] as const

// SavedReply currently stores the display title and body together in `text`.
const STARTER_REPLIES = [
  {
    shortcut: "chao",
    title: "Chào khách & hỏi nhu cầu",
    category: "Tư vấn",
    content:
      "Chào {{ten_khach}}, em là {{ten_nhan_vien}} từ {{ten_page}}. Anh/chị đang quan tâm sản phẩm nào để em tư vấn ạ?",
  },
  {
    shortcut: "baogia",
    title: "Báo giá nhanh",
    category: "Báo giá",
    content:
      "Dạ {{ten_khach}}, em gửi anh/chị báo giá sản phẩm. Anh/chị cho em biết mẫu và số lượng để {{ten_nhan_vien}} kiểm tra ưu đãi nhé.",
  },
  {
    shortcut: "ck",
    title: "Gửi thông tin chuyển khoản",
    category: "Thanh toán",
    content:
      "Dạ {{ten_khach}}, anh/chị vui lòng chuyển khoản theo thông tin {{ten_page}} gửi kèm. Nội dung: {{ten_khach}} {{sdt}}. Chuyển xong anh/chị gửi em ảnh xác nhận nhé.",
  },
  {
    shortcut: "chotdon",
    title: "Xác nhận đơn hàng",
    category: "Chốt đơn",
    content:
      "{{ten_page}} xin xác nhận đơn hàng của {{ten_khach}}, số điện thoại {{sdt}}. Anh/chị kiểm tra sản phẩm, số lượng và địa chỉ giúp em trước khi gửi hàng nhé.",
  },
  {
    shortcut: "giaohang",
    title: "Hẹn giao hàng",
    category: "Giao hàng",
    content:
      "Dạ {{ten_khach}}, {{ten_page}} sẽ liên hệ số {{sdt}} để hẹn giao hàng. Anh/chị cho em xin thời gian nhận hàng thuận tiện nhé.",
  },
] as const

export async function seedInboxStarterPresets(props: {
  workspaceId: string
  userId: string
}) {
  const { workspaceId, userId } = props
  const result = await db.transaction(async (tx) => {
    // Serialize repeated/concurrent clicks even though SavedReply has no unique shortcut.
    const [workspace] = await tx
      .select({ id: workspaceModel.id })
      .from(workspaceModel)
      .where(eq(workspaceModel.id, workspaceId))
      .for("update")
    if (!workspace) {
      throw new Error("Workspace not found")
    }
    const member = await tx.query.workspaceMemberModel.findFirst({
      where: { workspaceId, userId },
    })
    if (!member) {
      throw new Error("User must belong to workspace")
    }
    const tags = await tx.query.tagModel.findMany({
      where: { workspaceId, deletedAt: { isNull: true } },
    })
    const replies = await tx.query.savedReplyModel.findMany({
      where: { workspaceId },
    })
    const names = new Set(
      tags.map((tag) => tag.name.trim().toLocaleLowerCase("vi")),
    )
    const newTags = STARTER_TAGS.filter(
      ([name]) => !names.has(name.toLocaleLowerCase("vi")),
    )
    const newReplies = STARTER_REPLIES.filter(
      (reply) =>
        !replies.some(
          (existing) =>
            existing.shortcut.trim().toLowerCase() === reply.shortcut ||
            existing.text.split("\n")[0]?.trim().toLocaleLowerCase("vi") ===
              reply.title.toLocaleLowerCase("vi"),
        ),
    )
    if (newTags.length) {
      await tx
        .insert(tagModel)
        .values(newTags.map(([name, color]) => ({ workspaceId, name, color })))
    }
    if (newReplies.length) {
      await tx.insert(savedReplyModel).values(
        newReplies.map((reply) => ({
          workspaceId,
          shortcut: reply.shortcut,
          category: reply.category,
          text: `${reply.title}\n${reply.content}`,
          attachments: [],
        })),
      )
    }
    return {
      tagsCreated: newTags.length,
      savedRepliesCreated: newReplies.length,
    }
  })
  await invalidateCacheByTags([
    "tags",
    `tags:${workspaceId}`,
    "saved-replies",
    `saved-replies:${workspaceId}`,
  ])
  return result
}
