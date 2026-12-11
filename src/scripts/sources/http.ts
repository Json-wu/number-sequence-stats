export const REQUEST_INTERVAL_MS = 1000;

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const SPORTTERY_HEADERS = {
  "User-Agent": USER_AGENT,
  Referer: "https://static.sporttery.cn/",
  Accept: "application/json, text/plain, */*",
};

export const HISTORY_PAGE_HEADERS = {
  "User-Agent": USER_AGENT,
  Referer: "https://datachart.500.com/",
  Accept: "text/html,application/xhtml+xml",
};

export function publicError(error: unknown): string {
  const message = error instanceof Error ? error.message : "请求失败";
  return message.replace(/https?:\/\/\S+/g, "远程接口");
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function decodeBody(buffer: Buffer, contentType: string): string {
  const head = buffer.subarray(0, 2048).toString("latin1");
  const declared =
    contentType.match(/charset=([\w-]+)/i)?.[1] ??
    head.match(/charset=["']?([\w-]+)/i)?.[1] ??
    "utf-8";
  const charset = /gb/i.test(declared) ? "gb18030" : "utf-8";
  return new TextDecoder(charset).decode(buffer);
}

export async function requestJson<T>(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 30_000,
): Promise<T> {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function requestText(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 120_000,
): Promise<string> {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  return decodeBody(buffer, response.headers.get("content-type") ?? "");
}
