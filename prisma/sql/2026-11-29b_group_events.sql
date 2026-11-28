-- LỊCH HỌP của nhóm chat (model GroupEvent). Chỉ THÊM bảng + index, chạy lại nhiều lần không sao.
--   npx tsx scripts/apply-sql.ts prisma/sql/2026-11-29b_group_events.sql
CREATE TABLE IF NOT EXISTS "GroupEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "startsAt" DATETIME NOT NULL,
  "durationMin" INTEGER NOT NULL DEFAULT 60,
  "repeatWeekly" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "GroupEvent_conversationId_startsAt_idx" ON "GroupEvent"("conversationId", "startsAt");
