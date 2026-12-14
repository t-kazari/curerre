import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  "content-encoding",
  "transfer-encoding",
  "connection",
  "content-length",
]);

function getBackendBaseUrl(): string {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

async function proxyUpload(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
): Promise<NextResponse> {
  const { filename } = await context.params;
  const targetUrl = `${getBackendBaseUrl()}/uploads/${encodeURIComponent(filename)}`;

  const upstreamRes = await fetch(targetUrl, {
    method: req.method,
    redirect: "manual",
  });

  const resHeaders = new Headers();
  upstreamRes.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      resHeaders.set(key, value);
    }
  });

  if (upstreamRes.status === 204 || upstreamRes.status === 304) {
    return new NextResponse(null, {
      status: upstreamRes.status,
      headers: resHeaders,
    });
  }

  const resBody = await upstreamRes.arrayBuffer();
  return new NextResponse(resBody, {
    status: upstreamRes.status,
    headers: resHeaders,
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  return proxyUpload(req, context);
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  return proxyUpload(req, context);
}
