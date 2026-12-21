import type { NextRequest } from "next/server";
async function proxy(r: NextRequest) {
  const origin = process.env.API_URL || "http://127.0.0.1:8137";
  const headers = new Headers();
  for (const k of ["content-type", "authorization", "cookie", "x-twiggy"]) {
    const v = r.headers.get(k);
    if (v) headers.set(k, v);
  }
  const url = new URL(origin);
  url.pathname = r.nextUrl.pathname;
  url.search = r.nextUrl.search;
  const resp = await fetch(url, {
    method: r.method,
    headers,
    cache: "no-store",
    redirect: "manual",
    signal: r.signal,
    body: r.method === "GET" ? undefined : await r.text(),
  });
  const out = new Headers({ "Cache-Control": "no-store" });
  for (const k of ["content-type", "set-cookie"])
    if (resp.headers.has(k)) out.set(k, resp.headers.get(k)!);
  return new Response(resp.body, { status: resp.status, headers: out });
}
export { proxy as GET, proxy as POST, proxy as DELETE, proxy as PUT };
