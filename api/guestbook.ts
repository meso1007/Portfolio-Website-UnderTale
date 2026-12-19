// Vercel Function: guestbook backed by Notion.
// Replaces the old Fly.io Go backend. Runs same-origin under /api/guestbook.

const NOTION_VERSION = '2022-06-28';
const MAX_NAME_RUNES = 12;
const MAX_MESSAGE_RUNES = 50;
const MAX_BODY_BYTES = 2048;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 3;

// Best-effort per-instance rate limit. Serverless instances are not shared,
// but this still stops a single client from hammering a warm instance.
const rateLog = new Map<string, number[]>();

type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
  [Symbol.asyncIterator]?: () => AsyncIterator<unknown>;
};

type ApiResponse = {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
};

type GuestbookEntry = {
  id: string;
  name: string;
  message: string;
  date: string;
};

const sendJson = (res: ApiResponse, status: number, data: unknown): void => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
};

const defaultDate = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());

const getHeader = (req: ApiRequest, name: string): string => {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
};

const clientIp = (req: ApiRequest): string => {
  const forwarded = getHeader(req, 'x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = getHeader(req, 'x-real-ip');
  if (realIp) return realIp.trim();
  return req.socket?.remoteAddress ?? 'unknown';
};

const allowSubmission = (ip: string): boolean => {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;

  // Keep the map from growing without bound on long-lived instances.
  if (rateLog.size > 5000) {
    for (const [key, times] of rateLog) {
      if (times.every((t) => t <= cutoff)) rateLog.delete(key);
    }
  }

  const recent = (rateLog.get(ip) ?? []).filter((t) => t > cutoff);
  if (recent.length >= RATE_MAX) {
    rateLog.set(ip, recent);
    return false;
  }

  recent.push(now);
  rateLog.set(ip, recent);
  return true;
};

const readBody = async (req: ApiRequest): Promise<unknown> => {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  }

  if (typeof req[Symbol.asyncIterator] !== 'function') {
    return {};
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('TOO_LARGE');
    chunks.push(buffer);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
};

const notionRequest = async (path: string, init: RequestInit = {}): Promise<any> => {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('NOTION_TOKEN is not configured');

  const response = await fetch(`https://api.notion.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (data as { message?: string })?.message ?? 'unknown error';
    throw new Error(`Notion API error ${response.status}: ${message}`);
  }
  return data;
};

const plainText = (items: unknown): string => {
  if (!Array.isArray(items)) return '';
  return items
    .map((item) => (item as { plain_text?: string })?.plain_text ?? '')
    .join('');
};

const parseEntry = (page: any): GuestbookEntry => ({
  id: String(page?.id ?? ''),
  name: plainText(page?.properties?.Name?.title),
  message: plainText(page?.properties?.Message?.rich_text),
  date: String(page?.properties?.Date?.date?.start ?? '').slice(0, 10),
});

const listEntries = async (): Promise<GuestbookEntry[]> => {
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!databaseId) throw new Error('NOTION_DATABASE_ID is not configured');

  const data = await notionRequest(`/databases/${databaseId}/query`, {
    method: 'POST',
    body: JSON.stringify({ page_size: 100 }),
  });

  return (Array.isArray(data?.results) ? data.results : []).map(parseEntry);
};

const createEntry = async (name: string, message: string): Promise<GuestbookEntry> => {
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!databaseId) throw new Error('NOTION_DATABASE_ID is not configured');

  const date = defaultDate();
  const page = await notionRequest('/pages', {
    method: 'POST',
    body: JSON.stringify({
      parent: { database_id: databaseId },
      properties: {
        Name: { title: [{ text: { content: name } }] },
        Message: { rich_text: [{ text: { content: message } }] },
        Date: { date: { start: date } },
      },
    }),
  });

  return { id: String(page?.id ?? ''), name, message, date };
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!process.env.NOTION_TOKEN || !process.env.NOTION_DATABASE_ID) {
    sendJson(res, 500, { error: 'Guestbook is not configured' });
    return;
  }

  if (req.method === 'GET') {
    try {
      const entries = await listEntries();
      sendJson(res, 200, entries);
    } catch (error) {
      console.error('Failed to list guestbook entries:', error);
      sendJson(res, 500, { error: 'Failed to fetch entries' });
    }
    return;
  }

  if (req.method === 'POST') {
    const contentLength = Number(getHeader(req, 'content-length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      sendJson(res, 413, { error: 'Request body is too large' });
      return;
    }

    let payload: unknown;
    try {
      payload = await readBody(req);
    } catch (error) {
      if (error instanceof Error && error.message === 'TOO_LARGE') {
        sendJson(res, 413, { error: 'Request body is too large' });
      } else {
        sendJson(res, 400, { error: 'Invalid request body' });
      }
      return;
    }

    if (!payload || typeof payload !== 'object') {
      sendJson(res, 400, { error: 'Invalid request body' });
      return;
    }

    const body = payload as Record<string, unknown>;

    // Honeypot: real users never fill the hidden "website" field.
    if (typeof body.website === 'string' && body.website.trim() !== '') {
      sendJson(res, 400, { error: 'Invalid request' });
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!name || !message) {
      sendJson(res, 400, { error: 'Name and message are required' });
      return;
    }

    if (Array.from(name).length > MAX_NAME_RUNES) {
      sendJson(res, 400, { error: 'Name is too long (max 12 characters)' });
      return;
    }

    if (Array.from(message).length > MAX_MESSAGE_RUNES) {
      sendJson(res, 400, { error: 'Message is too long (max 50 characters)' });
      return;
    }

    if (!allowSubmission(clientIp(req))) {
      sendJson(res, 429, { error: 'Too many messages. Please try again later.' });
      return;
    }

    try {
      const entry = await createEntry(name, message);
      sendJson(res, 201, entry);
    } catch (error) {
      console.error('Failed to save guestbook entry:', error);
      sendJson(res, 500, { error: 'Failed to save entry' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}
