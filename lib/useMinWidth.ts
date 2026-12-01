"use client";

import { useSyncExternalStore } from "react";

// Màn hình đủ rộng chưa (VD 768 = md, 1024 = lg). Máy chủ + lần dựng đầu (hydrate) luôn trả false → không lệch HTML; ngay
// sau đó trình duyệt trả giá trị thật. Dùng để KHÔNG dựng các cột chỉ có trên máy tính (cột trái / phải) khi ở điện
// thoại: trước đây chúng vẫn được React dựng đầy đủ rồi bị ẩn bằng CSS — 12/2026 đo trang chủ điện thoại: 755 / 2 051
// phần tử là phần bị ẩn, cộng 1 lần gọi /api/jobs thừa.
export function useMinWidth(px: number): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(`(min-width: ${px}px)`);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(`(min-width: ${px}px)`).matches,
    () => false,
  );
}
