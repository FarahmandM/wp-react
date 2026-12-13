import axios, { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from 'axios';

export interface RecordedRequest {
  method: string;
  url: string;
  headers: Record<string, any>;
  data: any;
  withCredentials?: boolean;
}

export interface Reply {
  status: number;
  data?: any;
  headers?: Record<string, string>;
}

type Handler = (req: RecordedRequest) => Reply | Promise<Reply>;

export const requests: RecordedRequest[] = [];
let handler: Handler = () => ({ status: 404, data: { code: 'not_mocked' } });

/** Sets the fake server for all axios requests (global and per-instance). */
export function mockHttp(next: Handler) {
  requests.length = 0;
  handler = next;
}

const parse = (data: unknown) => {
  if (typeof data !== 'string') return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
};

// Installed once at import time; axios.create() copies the adapter from defaults.
axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
  const req: RecordedRequest = {
    method: (config.method || 'get').toUpperCase(),
    url: axios.getUri(config),
    headers: AxiosHeaders.from(config.headers as any).toJSON(),
    data: parse(config.data),
    withCredentials: config.withCredentials,
  };
  requests.push(req);
  const reply = await handler(req);
  const response = {
    data: reply.data,
    status: reply.status,
    statusText: String(reply.status),
    headers: reply.headers ?? {},
    config,
    request: {},
  };
  if (!config.validateStatus || config.validateStatus(reply.status)) return response;
  throw new AxiosError(
    `Request failed with status code ${reply.status}`,
    reply.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response as any
  );
};

export const authHeader = (req: RecordedRequest): string | undefined =>
  req.headers.Authorization ?? req.headers.authorization;
