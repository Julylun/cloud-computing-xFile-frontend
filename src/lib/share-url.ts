const INTERNAL_OR_LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "backend",
  "xfile-backend",
]);

function isLocalOrInternalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return INTERNAL_OR_LOCAL_HOSTS.has(lower) || !lower.includes(".");
}

/**
 * URL-encode từng segment của đường dẫn (giữ nguyên '/' phân tách, không double-encode).
 */
export function encodePathSegments(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return encodeURIComponent(decodeURIComponent(segment));
      } catch {
        return encodeURIComponent(segment);
      }
    })
    .join("/");
}

export function decodePathSegments(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("/");
}

export function getFrontendOrigin(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin.replace(/\/$/, "");
  }
  return (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

/**
 * Tạo đường dẫn trang chia sẻ đã được URL-encode đầy đủ (ưu tiên domain hiện tại của trình duyệt).
 */
export function buildShareUrl(
  id: string | number,
  sharePath?: string,
  origin?: string,
): string {
  const base = (origin ?? getFrontendOrigin()).replace(/\/$/, "");
  const encodedId = encodeURIComponent(String(id));
  if (!sharePath) {
    return `${base}/g/${encodedId}`;
  }

  const decodedPath = `/${decodePathSegments(sharePath)}`;
  return `${base}/g/${encodedId}?path=${encodeURIComponent(decodedPath)}`;
}

/**
 * Đảm bảo link tải / chia sẻ từ backend luôn dùng domain hiện tại (không bị localhost khi chạy production)
 * và được URL-encode hợp lệ.
 */
export function buildTeamShareUrl(
  linkId: number | string,
  slug: string,
  rawFullUrl?: string,
): string {
  const browserOrigin = getFrontendOrigin();
  if (browserOrigin) {
    return buildShareUrl(linkId, `/${slug}`, browserOrigin);
  }
  if (rawFullUrl) {
    return ensureEncodedUrl(rawFullUrl);
  }
  return buildShareUrl(linkId, `/${slug}`, "");
}

export function buildEncodedDownloadUrl(slug: string, rawDownloadUrl?: string): string {
  const browserOrigin = getFrontendOrigin();
  const encodedSlug = encodePathSegments(slug);

  if (rawDownloadUrl) {
    try {
      const parsed = new URL(rawDownloadUrl);
      const browserIsProd =
        Boolean(browserOrigin) &&
        !isLocalOrInternalHostname(new URL(browserOrigin).hostname);
      if (browserIsProd && isLocalOrInternalHostname(parsed.hostname)) {
        return `${browserOrigin}/api/backend/${encodedSlug}/download`;
      }
      return ensureEncodedUrl(rawDownloadUrl);
    } catch {
      // Fallback to browser origin below
    }
  }

  if (browserOrigin) {
    return `${browserOrigin}/api/backend/${encodedSlug}/download`;
  }
  return `/api/backend/${encodedSlug}/download`;
}

export function ensureEncodedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const encodedPath = parsed.pathname
      .split("/")
      .map((segment) => {
        if (!segment) return "";
        try {
          return encodeURIComponent(decodeURIComponent(segment));
        } catch {
          return encodeURIComponent(segment);
        }
      })
      .join("/");
    parsed.pathname = encodedPath || "/";
    return parsed.toString();
  } catch {
    return encodeURI(rawUrl);
  }
}
