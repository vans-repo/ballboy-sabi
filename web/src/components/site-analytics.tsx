"use client";

import { Analytics } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics: page views, no cookies. Query strings are dropped
 * before sending, so sign-in codes and other parameters never leave the
 * fan's browser. Admin pages aren't counted.
 */
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        if (url.pathname.startsWith("/admin")) return null;
        url.search = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
