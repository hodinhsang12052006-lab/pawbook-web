// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

// 12/2026 — CHỈ BÁO LỖI, không Replay / không tracing trên trình duyệt.
// Đo trên production (điện thoại tầm trung, CPU chậm 4×): Sentry chiếm ~2,5 s xử lý mỗi lần mở trang — gói Sentry
// 450 KB (~1,9 s trong ngăn xếp) + Replay/rrweb 124 KB (~0,65 s: chụp TOÀN BỘ trang rồi theo dõi mọi thay đổi DOM).
// `replaysOnErrorSampleRate: 1` bắt Replay chạy NỀN ở MỌI lượt xem để chờ lỗi → app giật / trễ khi cuộn, mở chat,
// ảnh hiện chậm. Tracing (browserTracing) bọc fetch / chuyển trang / long task ở mọi lượt. Lỗi JS vẫn gửi đủ về Sentry
// (kèm ngữ cảnh, breadcrumbs); muốn xem lại phiên nào thì bật Replay tạm thời rồi tắt.
Sentry.init({
  dsn: "https://ae19c5b7cf64789cb818f180b8e280b1@o4512136448376832.ingest.us.sentry.io/4512136510963712",
  // Không khai tracesSampleRate → không thêm browserTracingIntegration (không bọc mọi request / chuyển trang)
  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: [],
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
