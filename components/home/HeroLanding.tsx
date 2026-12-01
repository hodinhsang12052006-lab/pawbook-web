"use client";

// Landing hero for guests ("/" not signed in). Left: H1 (Fraunces, one foil run) · lede · primary CTA (the only
// glow on the page) + ghost · audience links · trust row. Right (≥ 1024): the 3D lacquer stack with the season
// layer; < 1024 the photo strip sits between the audience links and the trust row. No eyebrow pill, no role
// cards, no live counters, no entrance animation on text (LCP-safe). Copy: sentence case, EN + VI via tr().
import "@/components/marketing/marketing.css";
import React from "react";
import Link from "next/link";
import IntentLink from "@/components/marketing/IntentLink";
import { fraunces } from "@/lib/fonts";
import HeroLacquerStack from "@/components/home/HeroLacquerStack";
import { tr } from "@/lib/i18n/tr";
import { useTr } from "@/lib/i18n/useTr";

export default function HeroLanding({ onExploreJobs, className = "" }: { onExploreJobs: () => void; className?: string }) {
  useTr();
  return (
    <section data-hero className={`pn-hero ${fraunces.variable} ${className}`} aria-labelledby="hero-title">
      <div className="pn-hero-in">
        <div className="pn-hero-copy">
          {/* Khung tiêu đề: H1 + câu dẫn trong 1 tấm "plate" viền foil mảnh (không blur, không animation — LCP an toàn) */}
          <div className="pn-hero-plate" data-hero-plate>
            <h1 id="hero-title" data-hero-title className="pn-display pn-hero-h1">
              {tr("Nền tảng cho", "The platform for")}
              <br />
              <span className="pn-foil">{tr("ngành nail", "the nail industry")}</span>
            </h1>
            <span aria-hidden className="pn-hero-rule" />
            <p className="pn-hero-lede">
              {tr(
                "Khách thử mẫu rồi đặt lịch ngay, thợ tìm được chỗ làm hợp ý, chủ tiệm tuyển thợ nhanh hơn — tất cả trên một nền tảng, khắp nước Mỹ và Úc.",
                "Clients try on a look and book it, techs find the right chair, salons hire faster — one platform across the US and Australia.",
              )}
            </p>
          </div>
          <div className="pn-hero-ctas">
            <IntentLink href="/tryon" className="pn-btn pn-cta" data-hero-cta="client">
              {tr("Thử mẫu trên tay", "Try on nail looks")}
            </IntentLink>
            <IntentLink href="/salons" className="pn-btn pn-ghost">
              {tr("Tìm tiệm", "Find a salon")}
            </IntentLink>
          </div>
          <p className="pn-hero-aud">
            <span>
              {tr("Thợ nail? ", "Nail tech? ")}
              <Link
                href="/?tab=jobs"
                scroll={false}
                className="pn-link"
                data-hero-cta="tech"
                onClick={(e) => {
                  e.preventDefault();
                  onExploreJobs();
                }}
              >
                {tr("Xem việc làm", "Explore jobs")}
              </Link>
            </span>
            <span>
              {tr("Chủ tiệm? ", "Salon owner? ")}
              <IntentLink href="/auth/register?role=owner" className="pn-link" data-hero-cta="owner">
                {tr("Tuyển thợ", "Hire techs")}
              </IntentLink>
            </span>
          </p>
          <ul className="pn-hero-trust pn-dots" role="list">
            <li>{tr("Không thu phí thợ và tiệm", "No fees for techs or salons")}</li>
            <li>{tr("Có tiếng Anh và tiếng Việt", "English and Tiếng Việt")}</li>
            <li>{tr("Thử mẫu chạy ngay trên điện thoại", "Try-On runs on your phone")}</li>
          </ul>
        </div>
        <HeroLacquerStack />
      </div>
    </section>
  );
}
