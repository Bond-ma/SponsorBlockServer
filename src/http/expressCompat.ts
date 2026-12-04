import type { Context } from "hono";

export interface Request {
    method: string;
    url: string;
    originalUrl: string;
    path: string;
    query: Record<string, any>;
    params: Record<string, string>;
    body: any;
    rawBody?: Buffer;
    headers: Record<string, string | undefined>;
    ip: string;
    socket: { remoteAddress?: string };
    header(name: string): string | undefined;
    get(name: string): string | undefined;
}

export interface Response {
    statusCode: number;
    headersSent: boolean;
    locals: Record<string, any>;
    status(code: number): Response;
    set(field: string | Record<string, string>, value?: string): Response;
    header(field: string | Record<string, string>, value?: string): Response;
    setHeader(name: string, value: string | string[]): Response;
    getHeader(name: string): string | undefined;
    removeHeader(name: string): Response;
    type(contentType: string): Response;
    send(body?: any): Response;
    json(body?: any): Response;
    sendStatus(code: number): Response;
    end(body?: any): Response;
    once(event: string, listener: (...args: any[]) => void): Response;
    on(event: string, listener: (...args: any[]) => void): Response;
    setTimeout(msecs: number, callback?: () => void): Response;
}

export type NextFunction = (err?: any) => void;
export type RequestHandler = (req: any, res: Response, next: NextFunction) => any;

const STATUS_TEXT: Record<number, string> = {
    200: "OK",
    201: "Created",
    202: "Accepted",
    204: "No Content",
    304: "Not Modified",
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    409: "Conflict",
    429: "Too Many Requests",
    500: "Internal Server Error",
    502: "Bad Gateway",
    503: "Service Unavailable",
};

function parseQuery(urlStr: string): Record<string, any> {
    const url = new URL(urlStr);
    const query: Record<string, any> = {};
    for (const key of new Set(url.searchParams.keys())) {
        const values = url.searchParams.getAll(key);
        query[key] = values.length > 1 ? values : values[0];
    }
    return query;
}

export async function createCompatReqRes(c: Context): Promise<{
    req: Request;
    res: Response;
    toResponse: () => globalThis.Response;
}> {
    const headers: Record<string, string | undefined> = {};
    c.req.raw.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
    });

    const ip = headers["cf-connecting-ip"]
        ?? headers["x-forwarded-for"]?.split(",")[0]?.trim()
        ?? headers["x-real-ip"]
        ?? "127.0.0.1";

    let body: any = {};
    let rawBody: Buffer | undefined;
    if (!["GET", "HEAD"].includes(c.req.method)) {
        const text = await c.req.text();
        if (text) {
            rawBody = Buffer.from(text, "utf8");
            try {
                body = JSON.parse(text);
            } catch {
                body = text;
            }
        }
    }

    const urlObj = new URL(c.req.url);
    const req: Request = {
        method: c.req.method,
        url: urlObj.pathname + urlObj.search,
        originalUrl: urlObj.pathname + urlObj.search,
        path: urlObj.pathname,
        query: parseQuery(c.req.url),
        params: c.req.param() as Record<string, string>,
        body,
        rawBody,
        headers,
        ip,
        socket: { remoteAddress: ip },
        header(name: string) {
            return headers[name.toLowerCase()];
        },
        get(name: string) {
            return headers[name.toLowerCase()];
        },
    };

    const resHeaders = new Headers();
    let finalBody: BodyInit | null = null;
    let statusCode = 200;
    let headersSent = false;

    const res: Response = {
        get statusCode() {
            return statusCode;
        },
        set statusCode(code: number) {
            statusCode = code;
        },
        get headersSent() {
            return headersSent;
        },
        locals: {},
        status(code: number) {
            statusCode = code;
            return res;
        },
        set(field: string | Record<string, string>, value?: string) {
            if (typeof field === "string") {
                if (value !== undefined) resHeaders.set(field, String(value));
            } else {
                for (const [k, v] of Object.entries(field)) {
                    resHeaders.set(k, String(v));
                }
            }
            return res;
        },
        header(field: string | Record<string, string>, value?: string) {
            return res.set(field, value);
        },
        setHeader(name: string, value: string | string[]) {
            if (Array.isArray(value)) {
                resHeaders.delete(name);
                for (const item of value) resHeaders.append(name, item);
            } else {
                resHeaders.set(name, String(value));
            }
            return res;
        },
        getHeader(name: string) {
            return resHeaders.get(name) ?? undefined;
        },
        removeHeader(name: string) {
            resHeaders.delete(name);
            return res;
        },
        type(contentType: string) {
            const normalized = contentType === "application/json" || contentType === "json"
                ? "application/json; charset=utf-8"
                : contentType;
            resHeaders.set("content-type", normalized);
            return res;
        },
        send(payload?: any) {
            headersSent = true;
            if (payload === undefined || payload === null) {
                finalBody = null;
            } else if (typeof payload === "string") {
                if (!resHeaders.has("content-type")) {
                    resHeaders.set("content-type", "text/plain; charset=utf-8");
                }
                finalBody = payload;
            } else if (payload instanceof Uint8Array || payload instanceof ArrayBuffer) {
                finalBody = payload as BodyInit;
            } else if (typeof payload === "number" || typeof payload === "boolean") {
                if (!resHeaders.has("content-type")) {
                    resHeaders.set("content-type", "application/json; charset=utf-8");
                }
                finalBody = JSON.stringify(payload);
            } else {
                if (!resHeaders.has("content-type")) {
                    resHeaders.set("content-type", "application/json; charset=utf-8");
                }
                finalBody = JSON.stringify(payload);
            }
            return res;
        },
        json(payload?: any) {
            resHeaders.set("content-type", "application/json; charset=utf-8");
            return res.send(payload);
        },
        sendStatus(code: number) {
            statusCode = code;
            return res.send(STATUS_TEXT[code] ?? String(code));
        },
        end(payload?: any) {
            if (payload !== undefined) {
                return res.send(payload);
            }
            headersSent = true;
            return res;
        },
        once(_event: string, _listener: (...args: any[]) => void) {
            return res;
        },
        on(_event: string, _listener: (...args: any[]) => void) {
            return res;
        },
        setTimeout(_msecs: number, _callback?: () => void) {
            return res;
        },
    };

    return {
        req,
        res,
        toResponse: () => new globalThis.Response(statusCode === 204 || statusCode === 304 ? null : finalBody, {
            status: statusCode,
            headers: resHeaders,
        }),
    };
}
