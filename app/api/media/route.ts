import { NextRequest } from "next/server";

type ImageInfo = { thumburl?: string; url?: string };
type ImagePage = { index?: number; imageinfo?: ImageInfo[] };

const commons = "https://commons.wikimedia.org/w/api.php";
const mediaHosts = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);
const headers = { "user-agent": "WainhaGame/2.1 (geography game image resolver)" };
const imageTypes = /^image\/(?:jpeg|png|webp|gif|avif)(?:;|$)/i;

async function findImages(params: Record<string, string>, signal: AbortSignal) {
  const api = new URL(commons);
  api.search = new URLSearchParams({
    action: "query", prop: "imageinfo", iiprop: "url", iiurlwidth: "1280", format: "json", ...params,
  }).toString();
  const response = await fetch(api, { headers, signal });
  if (!response.ok) return [];
  const { query } = await response.json() as { query?: { pages?: Record<string, ImagePage> } };
  return Object.values(query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap(({ imageinfo }) => imageinfo ?? []);
}

async function openImage(images: ImageInfo[], signal: AbortSignal) {
  for (const image of images) {
    for (const source of [image.thumburl, image.url]) {
      if (!source) continue;
      try {
        const url = new URL(source);
        if (url.protocol !== "https:" || !mediaHosts.has(url.hostname)) continue;
        url.search = "";
        if (/\.svg$/i.test(url.pathname)) continue;
        const response = await fetch(url, { headers, signal, redirect: "error" });
        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && response.body && imageTypes.test(contentType)) {
          return new Response(response.body, {
            headers: { "content-type": contentType, "cache-control": "public,max-age=604800,stale-while-revalidate=2592000" },
          });
        }
        await response.body?.cancel();
      } catch {
        if (signal.aborted) break;
      }
    }
    if (signal.aborted) break;
  }
}

export async function GET(req: NextRequest) {
  const input = req.nextUrl.searchParams.get("q")?.trim().slice(0, 100);
  if (input) {
    const signal = AbortSignal.timeout(10_000);
    try {
      if (/\.(?:jpe?g|png|webp|gif|svg)$/i.test(input)) {
        const exact = await openImage(await findImages({ titles: `File:${input}` }, signal), signal);
        if (exact) return exact;
      }
      const search = input.replace(/\.[a-z0-9]+$/i, "").replace(/\bWikimedia Commons\b/i, "").trim();
      const matches = await findImages({ generator: "search", gsrsearch: search, gsrnamespace: "6", gsrlimit: "8" }, signal);
      const found = await openImage(matches, signal);
      if (found) return found;
    } catch (error) {
      console.error("Wainha image lookup failed", error instanceof Error ? error.name : "UnknownError");
    }
  }
  return new Response(null, { status: 404, headers: { "cache-control": "public,max-age=120" } });
}
