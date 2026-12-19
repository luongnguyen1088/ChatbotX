import { db } from "@chatbotx.io/database/client"
import { expect, test } from "vitest"

test("Drizzle compiles a conversation contact filter with any live tag and independent phone/name constraints", () => {
  const query = db.query.conversationModel
    .findMany({
      where: {
        workspaceId: "101",
        contact: {
          AND: [
            {
              blockedAt: { isNull: true },
              OR: [
                { firstName: { ilike: "%alice%" } },
                { phoneNumber: { ilike: "%0912%" } },
              ],
            },
            { tags: { id: { in: ["12", "13"] }, deletedAt: { isNull: true } } },
          ],
        },
      },
    })
    .toSQL()
  expect(query.params).toEqual(
    expect.arrayContaining(["101", "%alice%", "%0912%", "12", "13"]),
  )
  expect(query.sql).toContain("exists")
  expect(query.sql).toContain('"deletedAt" is null')
  expect(query.sql).toContain('"blockedAt" is null')
  expect(query.sql).toContain('"phoneNumber" ilike')
})
