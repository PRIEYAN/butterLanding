import type { Operation } from './api-docs';

export type Credentials = { keyId: string; secret: string };
export type RequestValues = Record<string, string>;
export type PreparedRequest = { url: string; method: string; headers: Record<string, string>; body?: string | File };

export function parameterKey(parameter: { in: string; name: string }) {
  return `${parameter.in}:${parameter.name}`;
}

export function initialValues(operation: Operation): RequestValues {
  return Object.fromEntries(operation.parameters.filter(p => p.in === 'path' || p.required && p.name !== 'Content-Length').map(p => [parameterKey(p), p.example ?? '']));
}

export function serverOrigin(server: string) {
  let url: URL;
  try { url = new URL(server); }
  catch { throw new Error('Enter a valid HTTP or HTTPS gateway URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP or HTTPS gateway URL without credentials, a query, or a fragment.');
  }
  return url;
}

export function prepareRequest(operation: Operation, server: string, values: RequestValues, bodyText: string, file?: File, contentType?: string): PreparedRequest {
  const base = serverOrigin(server.trim());
  let path = operation.path;
  const query = new URLSearchParams();
  const headers: Record<string, string> = {};
  for (const parameter of operation.parameters) {
    if (parameter.name === 'Content-Length' || parameter.name.endsWith('*')) continue;
    const value = values[parameterKey(parameter)] ?? '';
    if (!value && parameter.required) throw new Error(`${parameter.name} is required.`);
    if (!value) continue;
    if (parameter.schema.type === 'integer' && (!Number.isSafeInteger(Number(value)) || Number(value) < (parameter.schema.minimum ?? -Infinity) || Number(value) > (parameter.schema.maximum ?? Infinity))) {
      throw new Error(`${parameter.name} must be an integer${parameter.schema.minimum !== undefined ? ` of at least ${parameter.schema.minimum}` : ''}${parameter.schema.maximum !== undefined ? ` and at most ${parameter.schema.maximum}` : ''}.`);
    }
    if (parameter.schema.type === 'boolean' && value !== 'true' && value !== 'false') throw new Error(`${parameter.name} must be true or false.`);
    if (parameter.in === 'path') {
      // Browsers normalize dot segments before sending; do not silently target another resource.
      if (value.split('/').some(segment => segment === '.' || segment === '..')) throw new Error('Dot-only path segments cannot be sent by this browser. Use the Go SDK for this key.');
      const encode = (segment: string) => encodeURIComponent(segment).replace(/[!'()*]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
      path = path.replace(`{${parameter.name}}`, parameter.name === 'key' ? value.split('/').map(encode).join('/') : encode(value));
    } else if (parameter.in === 'query') query.set(parameter.name, value);
    else headers[parameter.name] = value;
  }
  const url = new URL(`${base.href.replace(/\/$/, '')}${path}`);
  url.search = query.toString();
  let body: string | File | undefined;
  if (operation.body?.binary) {
    if (!file) throw new Error('Choose a file to send as the request body.');
    body = file;
    headers['Content-Type'] = contentType?.trim() || file.type || 'application/octet-stream';
  } else if (operation.body) {
    try {
      const parsed = JSON.parse(bodyText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    } catch { throw new Error('The request body must be a valid JSON object.'); }
    body = bodyText;
    headers['Content-Type'] = 'application/json';
  }
  return { url: url.toString(), method: operation.method, headers, ...(body !== undefined ? { body } : {}) };
}

// Go url.QueryEscape preserves ~, escapes !'()*, and uses + for spaces.
const queryEscape = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, '+');
const byteCompare = (a: string, b: string) => {
  const encoder = new TextEncoder();
  const left = encoder.encode(a), right = encoder.encode(b);
  for (let i = 0; i < Math.min(left.length, right.length); i++) if (left[i] !== right[i]) return left[i] - right[i];
  return left.length - right.length;
};
export function canonicalQuery(query: URLSearchParams) {
  return Array.from(query.entries()).filter(([name]) => name !== 'X-Butter-Signature').sort(([ak, av], [bk, bv]) => byteCompare(ak, bk) || byteCompare(av, bv)).map(([name, value]) => `${queryEscape(name)}=${queryEscape(value)}`).join('&');
}

export function canonicalRequest(request: PreparedRequest, date: string) {
  const url = new URL(request.url);
  return ['BUTTER1-HMAC-SHA256', request.method.toUpperCase(), url.pathname, canonicalQuery(url.searchParams), date, 'UNSIGNED-PAYLOAD', (request.headers['Content-Type'] ?? '').toLowerCase(), request.headers['Idempotency-Key'] ?? ''].join('\n');
}

export async function signRequest(request: PreparedRequest, credentials: Credentials, now = Date.now()): Promise<PreparedRequest> {
  if (!globalThis.crypto?.subtle) throw new Error('Browser signing requires HTTPS or localhost.');
  const encoder = new TextEncoder();
  const date = Math.floor(now / 1000).toString();
  const key = await crypto.subtle.importKey('raw', encoder.encode(credentials.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(canonicalRequest(request, date)));
  const hex = Array.from(new Uint8Array(signature)).map(byte => byte.toString(16).padStart(2, '0')).join('');
  return { ...request, headers: { ...request.headers, 'X-Butter-Date': date, 'X-Butter-Content-SHA256': 'UNSIGNED-PAYLOAD', Authorization: `BUTTER1-HMAC-SHA256 Credential=${credentials.keyId}, Signature=${hex}` } };
}

export function curlExample(operation: Operation, server: string) {
  let path = operation.path;
  for (const p of operation.parameters.filter(p => p.in === 'path')) path = path.replace(`{${p.name}}`, p.example ?? `{${p.name}}`);
  const quote = (value: string) => `'${value.replace(/'/g, `'"'"'`)}'`;
  const lines = [`curl ${operation.method === 'HEAD' ? '--head' : `-X ${operation.method}`} ${quote(`${server.trim().replace(/\/$/, '')}${path}`)}`];
  if (operation.id !== 'health') lines.push('  -H "Authorization: $BUTTER_AUTHORIZATION"', '  -H "X-Butter-Date: $BUTTER_DATE"', '  -H "X-Butter-Content-SHA256: UNSIGNED-PAYLOAD"');
  for (const p of operation.parameters.filter(p => p.in === 'header' && p.required && p.name !== 'Content-Length')) lines.push(`  -H ${quote(`${p.name}: ${p.example ?? '<latest-upload-token>'}`)}`);
  if (operation.body) lines.push(`  -H 'Content-Type: ${operation.body.binary ? 'application/octet-stream' : 'application/json'}'`, `  --data-binary ${operation.body.binary ? '@./file' : quote(JSON.stringify(operation.body.example, null, 2))}`);
  return lines.join(' \\\n');
}
