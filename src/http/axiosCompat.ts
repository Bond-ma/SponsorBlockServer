export class AxiosError<T = any> extends Error {
    response?: { status: number; data: T; headers: Record<string, string> };
    code?: string;
    isAxiosError = true;

    constructor(message: string, code?: string, response?: { status: number; data: T; headers: Record<string, string> }) {
        super(message);
        this.name = "AxiosError";
        this.code = code;
        this.response = response;
    }
}

export interface AxiosRequestConfig {
    url?: string;
    method?: string;
    baseURL?: string;
    params?: Record<string, any>;
    headers?: Record<string, string>;
    data?: any;
    timeout?: number;
    responseType?: "json" | "text" | "arraybuffer" | "stream";
    validateStatus?: (status: number) => boolean;
    [key: string]: any;
}

export interface AxiosResponse<T = any> {
    data: T;
    status: number;
    statusText: string;
    headers: Record<string, string>;
    config: AxiosRequestConfig;
}

async function request<T = any>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    const base = config.baseURL ?? "";
    const rawUrl = config.url ?? "";
    const url = new URL(rawUrl.startsWith("http") ? rawUrl : `${base}${rawUrl}`);
    if (config.params) {
        for (const [k, v] of Object.entries(config.params)) {
            if (v !== undefined && v !== null) {
                url.searchParams.set(k, String(v));
            }
        }
    }

    const headers = new Headers(config.headers ?? {});
    let body: BodyInit | undefined;
    if (config.data !== undefined && config.method && !["GET", "HEAD"].includes(config.method.toUpperCase())) {
        if (typeof config.data === "string" || config.data instanceof Uint8Array || config.data instanceof ArrayBuffer) {
            body = config.data as BodyInit;
        } else {
            if (!headers.has("content-type")) headers.set("content-type", "application/json");
            body = JSON.stringify(config.data);
        }
    }

    const init: RequestInit = {
        method: (config.method ?? "GET").toUpperCase(),
        headers,
        body,
        signal: config.timeout ? AbortSignal.timeout(config.timeout) : undefined,
    };

    const res = await fetch(url.toString(), init);
    const respHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
        respHeaders[k.toLowerCase()] = v;
    });

    let data: any;
    if (config.responseType === "arraybuffer") {
        data = await res.arrayBuffer();
    } else if (config.responseType === "stream") {
        data = res.body;
    } else if (config.responseType === "text") {
        data = await res.text();
    } else {
        const text = await res.text();
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            data = text;
        }
    }

    const isValid = config.validateStatus ? config.validateStatus(res.status) : res.status >= 200 && res.status < 300;
    if (!isValid) {
        throw new AxiosError(`Request failed with status code ${res.status}`, String(res.status), {
            status: res.status,
            data,
            headers: respHeaders,
        });
    }

    return {
        data,
        status: res.status,
        statusText: res.statusText,
        headers: respHeaders,
        config,
    };
}

const axios = Object.assign(
    <T = any>(config: AxiosRequestConfig) => request<T>(config),
    {
        get<T = any>(url: string, config: AxiosRequestConfig = {}) {
            return request<T>({ ...config, method: "GET", url });
        },
        post<T = any>(url: string, data?: any, config: AxiosRequestConfig = {}) {
            return request<T>({ ...config, method: "POST", url, data });
        },
        put<T = any>(url: string, data?: any, config: AxiosRequestConfig = {}) {
            return request<T>({ ...config, method: "PUT", url, data });
        },
        delete<T = any>(url: string, config: AxiosRequestConfig = {}) {
            return request<T>({ ...config, method: "DELETE", url });
        },
        create(defaults: AxiosRequestConfig = {}) {
            return {
                get: <T = any>(url: string, cfg: AxiosRequestConfig = {}) => request<T>({ ...defaults, ...cfg, method: "GET", url }),
                post: <T = any>(url: string, data?: any, cfg: AxiosRequestConfig = {}) => request<T>({ ...defaults, ...cfg, method: "POST", url, data }),
            };
        },
        isAxiosError(err: unknown): err is AxiosError {
            return err instanceof AxiosError || Boolean((err as any)?.isAxiosError);
        },
    }
);

export default axios;
