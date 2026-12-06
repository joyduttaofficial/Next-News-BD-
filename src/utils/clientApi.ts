export function navigateTo(path: string): void {
  if (window.location.pathname + window.location.search === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const CONSENT_KEY = 'nextnews_analytics_consent';

export function getAnalyticsConsent(): 'granted' | 'denied' | 'unset' {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    if (v === 'granted' || v === 'denied') return v;
  } catch {
    // ignore storage restriction
  }
  return 'unset';
}

export function setAnalyticsConsent(choice: 'granted' | 'denied'): void {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // ignore
  }
  // Google Consent Mode: GA4/GTM (if configured in the SEO panel) start with
  // analytics storage denied and only switch on when the reader accepts.
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  if (typeof w.gtag === 'function') {
    w.gtag('consent', 'update', {
      analytics_storage: choice,
      ad_storage: choice,
      ad_user_data: choice,
      ad_personalization: choice,
    });
  }
}

let inMemoryClientSessionId: string | null = null;
function getAnonSessionId(): string {
  if (inMemoryClientSessionId) return inMemoryClientSessionId;
  inMemoryClientSessionId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return inMemoryClientSessionId;
}

export async function trackAnalyticsEvent(payload: {
  eventType: 'pageview' | 'article_view' | 'article_share' | 'engagement' | 'link_click';
  pagePath: string;
  targetUrl?: string;
  articleId?: string;
  categoryId?: string;
  publisherId?: string;
  divisionId?: string | null;
  districtId?: string | null;
  scrollDepth?: number;
  durationSeconds?: number;
  keepalive?: boolean;
}): Promise<void> {
  // Respect user privacy consent withdrawal (BD PDPA 2026)
  if (getAnalyticsConsent() === 'denied') return;

  try {
    const params = new URLSearchParams(window.location.search);
    const utmCampaign = params.get('utm_campaign') || undefined;
    const { keepalive, ...rest } = payload;
    await fetch('/api/analytics/collect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: Boolean(keepalive),
      body: JSON.stringify({
        ...rest,
        utmCampaign,
        referrer: document.referrer || undefined,
        clientSessionId: getAnonSessionId(),
      }),
    });
  } catch {
    // non-blocking analytics
  }
}

export function trackLinkClick(payload: {
  targetUrl: string;
  pagePath?: string;
  articleId?: string;
  publisherId?: string;
  categoryId?: string;
}): void {
  void trackAnalyticsEvent({
    eventType: 'link_click',
    pagePath: payload.pagePath || window.location.pathname,
    targetUrl: payload.targetUrl,
    articleId: payload.articleId,
    publisherId: payload.publisherId,
    categoryId: payload.categoryId,
    keepalive: true,
  });
}

export async function trackAdEvent(adId: string, action: 'impression' | 'click'): Promise<void> {
  try {
    await fetch('/api/ads/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adId, action }),
    });
  } catch {
    // ignore
  }
}
