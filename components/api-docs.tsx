'use client';

import { useEffect, useRef, useState } from 'react';
import { apiGroups, defaultServer, errorCodes, gatewaySource, operations, schemas, sourceRevision } from '../lib/api-docs';
import type { Method, Operation, Schema } from '../lib/api-docs';
import { curlExample, initialValues, parameterKey, prepareRequest, serverOrigin, signRequest } from '../lib/api-request';
import type { Credentials, RequestValues } from '../lib/api-request';

const methods: Method[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

function Icon({ name, size = 16 }: { name: 'search' | 'lock' | 'arrow' | 'chevron' | 'copy' | 'code'; size?: number }) {
  const paths = { search: 'm21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', lock: 'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4M12 14v3', arrow: 'M5 19 19 5M5 5h14v14', chevron: 'm6 9 6 6 6-6', copy: 'M9 9h12v12H9zM15 9V3H3v12h6', code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18' };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function CodeBlock({ code, label = 'JSON' }: { code: string; label?: string }) {
  const [copied, setCopied] = useState('');
  useEffect(() => { if (copied) { const timer = setTimeout(() => setCopied(''), 2200); return () => clearTimeout(timer); } }, [copied]);
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopied('Copied'); }
    catch { setCopied('Select text to copy'); }
  }
  return <div className="api-code"><div className="api-code-bar"><span>{label}</span><button type="button" onClick={copy} aria-label={`Copy ${label}`}><Icon name="copy" /> <span aria-live="polite">{copied || 'Copy'}</span></button></div><pre tabIndex={0} role="region" aria-label={`${label} code sample`}><code>{code}</code></pre></div>;
}

function Example({ schema, example }: { schema?: string; example?: unknown }) {
  const [showSchema, setShowSchema] = useState(false);
  if (!schema && example === undefined) return null;
  return <div className="api-example">
    <div className="api-tabs" aria-label="Example display">
      {example !== undefined && <button type="button" aria-pressed={!showSchema} onClick={() => setShowSchema(false)}>Example value</button>}
      {schema && <button type="button" aria-pressed={showSchema || example === undefined} onClick={() => setShowSchema(true)}>Schema <span>{schema}</span></button>}
    </div>
    <CodeBlock code={JSON.stringify(showSchema || example === undefined ? schemas[schema!] : example, null, 2)} label={showSchema || example === undefined ? 'JSON Schema' : 'application/json'} />
  </div>;
}

function AuthDialog({ onSave, onClose, server }: { onSave: (credentials: Credentials) => void; onClose: () => void; server: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="api-auth-dialog" aria-labelledby="authorize-title" onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="api-dialog-heading"><span className="api-label">Gateway credentials</span><button type="button" className="api-close" aria-label="Close authorization" onClick={onClose}>×</button></div>
    <h2 id="authorize-title">Authorize requests.</h2>
    <p>Use a gateway access key to sign requests to <strong>{server}</strong>. The secret stays in this tab’s memory and is cleared on refresh.</p>
    <form onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ keyId: String(data.get('keyId')).trim(), secret: String(data.get('secret')).trim() }); }}>
      <label className="api-field">Access key ID<input name="keyId" autoComplete="off" placeholder="BK…" required pattern="BK[A-Z2-7]{18}" title="BK followed by 18 uppercase base32 characters (A–Z, 2–7)." /></label>
      <label className="api-field">Secret access key<input name="secret" type="password" autoComplete="off" placeholder="Your gateway secret" required pattern="[A-Za-z0-9_-]{40}" title="Your 40-character gateway secret." /></label>
      <p className="api-hint">BUTTER1-HMAC-SHA256 · Requests are signed locally using Web Crypto. Changing the server clears authorization.</p>
      <button type="submit" className="api-button api-button-pink"><Icon name="lock" /> Authorize</button>
    </form>
  </dialog>;
}

type LiveResponse = { status: number; statusText: string; elapsed: number; headers: string; body: string; url: string };

function RequestPanel({ operation, server, credentials }: { operation: Operation; server: string; credentials: Credentials | null }) {
  const [values, setValues] = useState<RequestValues>(() => initialValues(operation));
  const [body, setBody] = useState(JSON.stringify(operation.body?.example ?? {}, null, 2));
  const [file, setFile] = useState<File>();
  const [contentType, setContentType] = useState('application/octet-stream');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LiveResponse | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function execute(event: React.FormEvent) {
    event.preventDefault();
    setError(''); setResult(null); setLoading(true);
    const abort = new AbortController(); controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 300000);
    const started = performance.now();
    try {
      let request = prepareRequest(operation, server, values, body, file, contentType);
      if (!operation.public && !credentials) throw new Error('Authorize with a gateway access key before executing this operation.');
      if (credentials && operation.id !== 'health') request = await signRequest(request, credentials);
      const response = await fetch(request.url, { method: request.method, headers: request.headers, body: request.body, signal: abort.signal, credentials: 'omit', redirect: 'error', cache: 'no-store' });
      // Keep previews bounded even when a gateway permits full-file streaming.
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      const limit = 65536;
      let length = 0, truncated = false;
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const remaining = limit - length;
          chunks.push(value.subarray(0, remaining));
          length += Math.min(value.length, remaining);
          if (value.length > remaining || length === limit) { truncated = true; await reader.cancel(); break; }
        }
      }
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const type = response.headers.get('content-type') ?? '';
      let text = !length ? '(No response body)' : /json|text|xml|javascript/.test(type) ? new TextDecoder().decode(bytes) : `Binary response (${length.toLocaleString()} bytes${truncated ? ' previewed' : ''}). Use the cURL example or SDK to save the file.`;
      if (type.includes('json') && length && !truncated) { try { text = JSON.stringify(JSON.parse(text), null, 2); } catch { /* Show non-JSON server output as text. */ } }
      if (truncated) text += '\n\n[Preview limited to 64 KiB; the remaining response was not downloaded.]';
      setResult({ status: response.status, statusText: response.statusText, elapsed: Math.round(performance.now() - started), headers: Array.from(response.headers.entries()).map(([name, value]) => `${name}: ${value}`).join('\n'), body: text, url: request.url });
    } catch (cause) {
      setError(abort.signal.aborted ? 'Request cancelled or timed out.' : cause instanceof TypeError ? 'The browser could not reach this gateway. Check the URL and network, allow this page’s origin in BUTTER_CORS_ORIGINS, and use HTTPS when this page is served over HTTPS.' : cause instanceof Error ? cause.message : 'The request failed.');
    } finally { clearTimeout(timeout); controller.current = null; setLoading(false); }
  }

  const parameters = operation.parameters.filter(p => p.name !== 'Content-Length' && !p.name.endsWith('*'));
  return <form className="api-try-panel" onSubmit={execute}>
    <div className="api-detail-title"><h4>Request builder</h4><span>{credentials ? `Signing as ${credentials.keyId}` : 'Anonymous request'}</span></div>
    {parameters.length > 0 && <div className="api-input-grid">{parameters.map(parameter => <label className="api-field" key={parameterKey(parameter)}>{parameter.name} {parameter.required && <span className="api-required">*</span>}<span className="api-field-location">{parameter.in}</span>
      <input required={parameter.required} value={values[parameterKey(parameter)] ?? ''} disabled={loading} placeholder={parameter.example ?? parameter.schema.type ?? 'string'} onChange={event => setValues(previous => ({ ...previous, [parameterKey(parameter)]: event.target.value }))} aria-label={`${operation.id} ${parameter.name}`} />
      <small>{parameter.description}</small>
    </label>)}</div>}
    {operation.body?.binary ? <div className="api-input-grid"><label className="api-field">File bytes <span className="api-required">*</span><input type="file" required disabled={loading} onChange={event => { const next = event.target.files?.[0]; setFile(next); setContentType(next?.type || 'application/octet-stream'); }} /><small>{operation.body.description} Content-Length is set by the browser.</small></label><label className="api-field">Content-Type<input value={contentType} onChange={event => setContentType(event.target.value)} disabled={loading} /></label></div> : operation.body ? <label className="api-field">Request body <span className="api-required">*</span><textarea rows={9} spellCheck={false} value={body} onChange={event => setBody(event.target.value)} disabled={loading} aria-label={`${operation.id} request body`} required /></label> : null}
    <div className="api-execute-row"><button type="submit" className="api-button api-button-dark" disabled={loading}>{loading ? 'Sending…' : 'Execute request'} <span aria-hidden="true">→</span></button>{loading && <button type="button" className="api-button" onClick={() => controller.current?.abort()}>Cancel</button>}<p>Runs against <strong>{server}</strong>. Writes and deletes change your data.</p></div>
    {error && <p className="api-request-error" role="alert">{error}</p>}
    {result && <div className="api-live-response" aria-live="polite"><div className="api-detail-title"><h4>Server response <span className={result.status < 400 ? 'api-success' : 'api-failure'}>{result.status} {result.statusText}</span></h4><span>{result.elapsed} ms</span></div><p className="api-request-url">{result.url}</p><CodeBlock code={result.body} label="Response body" /><details className="api-response-headers"><summary>Response headers</summary><CodeBlock code={result.headers || '(No readable headers)'} label="Headers" /><p className="api-hint">Cross-origin requests only expose headers allowed by the gateway’s CORS configuration.</p></details></div>}
  </form>;
}

function Endpoint({ operation, expanded, toggle, server, credentials }: { operation: Operation; expanded: boolean; toggle: () => void; server: string; credentials: Credentials | null }) {
  const [trying, setTrying] = useState(false);
  const [responseCode, setResponseCode] = useState(Object.keys(operation.responses)[0]);
  const selected = operation.responses[responseCode];
  return <article className={`api-operation api-method-${operation.method.toLowerCase()}${expanded ? ' is-expanded' : ''}`} id={operation.id}>
    <div className="api-operation-heading"><button type="button" className="api-operation-toggle" aria-expanded={expanded} aria-controls={`${operation.id}-content`} onClick={toggle}><span className="api-method">{operation.method}</span><code className="api-path">{operation.path}</code><span className="api-summary">{operation.summary}</span><span className="api-operation-lock" title={operation.scope}><Icon name={operation.id === 'health' ? 'code' : 'lock'} size={14} /></span><span className="api-chevron"><Icon name="chevron" /></span></button><a className="api-permalink" href={`#${operation.id}`} aria-label={`Link to ${operation.summary}`} onClick={() => { if (!expanded) toggle(); }}>#</a></div>
    {expanded && <div className="api-operation-body" id={`${operation.id}-content`}>
      <div className="api-operation-intro"><div><h3>{operation.summary}</h3><p>{operation.description}</p><span className="api-scope"><Icon name="lock" size={12} /> {operation.scope}</span></div><button type="button" className={`api-button${trying ? '' : ' api-button-outline'}`} onClick={() => setTrying(!trying)} aria-expanded={trying}>{trying ? 'Close builder' : 'Try it out'} <Icon name="code" /></button></div>
      {operation.parameters.length > 0 && <><h4>Parameters</h4><div className="api-table-wrap"><table className="api-table"><thead><tr><th>Name</th><th>Description</th></tr></thead><tbody>{operation.parameters.map(parameter => <tr key={parameterKey(parameter)}><td><code>{parameter.name}</code>{parameter.required && <span className="api-required"> required</span>}<small>{parameter.schema.type} · {parameter.in}</small></td><td>{parameter.description}{parameter.schema.default !== undefined && <small>Default: <code>{String(parameter.schema.default)}</code></small>}</td></tr>)}</tbody></table></div></>}
      {operation.body && <><div className="api-detail-title"><h4>Request body <span className="api-required">required</span></h4><code>{operation.body.binary ? 'binary' : 'application/json'}</code></div><p>{operation.body.description}</p>{operation.body.schema && <Example schema={operation.body.schema} example={operation.body.example} />}</>}
      {trying && <RequestPanel key={server} operation={operation} server={server} credentials={credentials} />}
      <details className="api-curl"><summary>cURL example <span>↗</span></summary>{operation.id !== 'health' && <p className="api-hint">Set BUTTER_AUTHORIZATION and BUTTER_DATE to the HMAC authorization value and timestamp for this exact request. See <a href="#authentication">authentication</a> for the signing format; the Go SDK signs automatically.</p>}<CodeBlock code={curlExample(operation, server)} label="cURL" /></details>
      <div className="api-detail-title"><h4>Responses</h4><span>Every response includes X-Butter-Request-Id</span></div>
      <div className="api-table-wrap"><table className="api-table api-responses"><thead><tr><th>Code</th><th>Description</th></tr></thead><tbody>{Object.entries(operation.responses).map(([code, result]) => <tr key={code} className={code === responseCode ? 'is-selected' : ''}><td><button type="button" onClick={() => setResponseCode(code)} aria-label={`${operation.id} response ${code}`} aria-pressed={code === responseCode}>{code}</button></td><td>{result.description}</td></tr>)}</tbody></table></div>
      {selected.headers && <details className="api-response-headers"><summary>Response headers for {responseCode}</summary><div className="api-table-wrap"><table className="api-table"><tbody>{Object.entries(selected.headers).map(([name, description]) => <tr key={name}><td><code>{name}</code></td><td>{description}</td></tr>)}</tbody></table></div></details>}
      {operation.method === 'HEAD' ? <p className="api-hint">HEAD responses have no body, including errors.</p> : selected.binary ? <div className="api-binary"><Icon name="code" /> Binary object bytes · Content-Type is the stored media type.</div> : <Example key={responseCode} schema={selected.schema} example={selected.example ?? (selected.schema === 'Error' ? { error: { code: selected.description.match(/^[A-Za-z]+/)?.[0] ?? 'InternalError', message: selected.description, requestId: 'aa1d8a90611ec5bf', retryAfter: responseCode === '503' ? 5 : 0 } } : undefined)} />}
    </div>}
  </article>;
}

function SchemaFields({ schema }: { schema: Schema }) {
  return <div className="api-table-wrap"><table className="api-table"><thead><tr><th>Property</th><th>Type / description</th></tr></thead><tbody>{Object.entries(schema.properties ?? {}).map(([name, property]) => <tr key={name}><td><code>{name}</code>{schema.required?.includes(name) && <span className="api-required"> required</span>}</td><td><code>{property.$ref?.split('/').pop() ?? property.type}{property.type === 'array' ? ` of ${property.items?.$ref?.split('/').pop() ?? property.items?.type}` : ''}</code>{property.description && <small>{property.description}</small>}{property.enum && <small>{property.enum.join(' | ')}</small>}</td></tr>)}</tbody></table></div>;
}

export function ApiDocs() {
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('ALL');
  const [expanded, setExpanded] = useState<string[]>([]);
  const [server, setServer] = useState(defaultServer);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [authorize, setAuthorize] = useState(false);
  const [serverError, setServerError] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const openHash = () => {
      const id = window.location.hash.slice(1);
      if (operations.some(operation => operation.id === id)) {
        setSearch(''); setMethod('ALL');
        setExpanded(previous => previous.includes(id) ? previous : [...previous, id]);
        requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
      }
    };
    openHash(); window.addEventListener('hashchange', openHash);
    const shortcut = (event: KeyboardEvent) => { if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName) && !document.querySelector('dialog[open]')) { event.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', shortcut);
    return () => { window.removeEventListener('hashchange', openHash); window.removeEventListener('keydown', shortcut); };
  }, []);

  const tokens = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filtered = operations.filter(operation => (method === 'ALL' || method === operation.method) && tokens.every(token => `${operation.method} ${operation.path} ${operation.summary} ${operation.description} ${operation.group} ${operation.scope}`.toLowerCase().includes(token)));
  const allExpanded = filtered.length > 0 && filtered.every(operation => expanded.includes(operation.id));
  function openAuthorization() {
    try { serverOrigin(server); setServerError(''); setAuthorize(true); }
    catch (error) { setServerError(error instanceof Error ? error.message : 'Enter a valid gateway URL.'); }
  }
  const clearFilters = () => { setSearch(''); setMethod('ALL'); };

  return <div className="api-docs">
    <a href="#api-main" className="api-skip">Skip to API reference</a>
    <header className="api-header"><nav className="api-header-inner" aria-label="Main navigation"><a className="wordmark" href="/" aria-label="butterDB home"><span className="mark">b</span> butterDB</a><div className="api-header-divider" /><a className="api-header-title" href="/api-docs">Developer docs <span>v1</span></a><div className="api-header-links"><a href="/">Overview</a><a href={gatewaySource} target="_blank" rel="noreferrer">GitHub <Icon name="arrow" size={13} /></a><a className="api-spec-link" href="/api-docs/openapi.json" download="butter-gateway.openapi.json">OpenAPI <span aria-hidden="true">↓</span></a></div></nav></header>
    <div className="api-layout">
      <aside className="api-sidebar"><nav aria-label="API documentation"><p className="api-label">Documentation</p><a className="api-sidebar-overview" href="#overview"><Icon name="code" /> API reference <span>v1</span></a><a href="#authentication">Authentication</a><a href="#usage">Usage & limits</a><p className="api-label api-sidebar-label">Endpoints <span>{operations.length}</span></p>{apiGroups.map(group => <a key={group.id} href={`#${group.id}`} onClick={clearFilters}>{group.name}<span>{operations.filter(operation => operation.group === group.id).length.toString().padStart(2, '0')}</span></a>)}<p className="api-label api-sidebar-label">Resources</p><a href="#errors">Errors & status codes</a><a href="#schemas">Schemas <span>{Object.keys(schemas).length}</span></a><a href="/api-docs/openapi.json" download="butter-gateway.openapi.json">Download OpenAPI <span>↓</span></a></nav><div className="api-sidebar-note"><span className="status-dot" /><strong>Your storage. Your API.</strong><p>Self-hosted, just like butterDB.</p><a href={`${gatewaySource}#quick-start`} target="_blank" rel="noreferrer">Set up your gateway <span>↗</span></a></div></aside>
      <main className="api-main" id="api-main">
        <section id="overview" className="api-overview"><div className="api-breadcrumb">butterDB <span>/</span> ButterGateway <span>/</span> API reference</div><p className="api-label"><span className="status-dot" /> The HTTP layer for your storage</p><div className="api-title-row"><h1>ButterGateway <em>API.</em></h1><span className="api-version">v1</span></div><p className="api-lede">Your files, a few HTTP requests away. Create buckets, move objects, and stream bytes from the storage you already own.</p><div className="api-meta"><span><i /> {operations.length} operations</span><span>JSON + binary</span><span>OpenAPI 3.0</span><span>Self-hosted</span></div><div className="api-intro-note"><span className="api-note-symbol">⌁</span><p><strong>The same butterDB storage. A simple HTTP interface.</strong><br />Use the gateway from your app or service. Buckets, object keys, encryption, and Telegram-backed storage follow the butterDB model.</p><a href={`${gatewaySource}/blob/${sourceRevision}/README.md`} target="_blank" rel="noreferrer" aria-label="Read the ButterGateway guide"><Icon name="arrow" size={20} /></a></div></section>
        <section className="api-connection" aria-labelledby="server-title"><div className="api-server-field"><label className="api-label" id="server-title" htmlFor="gateway-server">Server URL</label><div className="api-server-input"><span aria-hidden="true">↳</span><input id="gateway-server" type="url" value={server} onChange={event => { setServer(event.target.value); setCredentials(null); setServerError(''); }} spellCheck={false} aria-describedby="server-help" /></div><p id="server-help">Point the explorer at your own ButterGateway instance.</p></div><div className="api-authorize"><button type="button" className={`api-button ${credentials ? 'api-button-authorized' : 'api-button-pink'}`} onClick={credentials ? () => setCredentials(null) : openAuthorization}><Icon name="lock" />{credentials ? 'Clear authorization' : 'Authorize'}</button><span>{credentials ? `Signing key: ${credentials.keyId}` : 'BUTTER1-HMAC-SHA256'}</span></div>{serverError && <p className="api-request-error" role="alert">{serverError}</p>}</section>
        <div className="api-toolbar"><div className="api-search"><Icon name="search" /><input ref={searchRef} type="search" aria-label="Search endpoints" placeholder="Search endpoints, paths, or descriptions…" value={search} onChange={event => setSearch(event.target.value)} /><kbd>/</kbd></div><select value={method} onChange={event => setMethod(event.target.value)} aria-label="Filter by HTTP method"><option value="ALL">All methods</option>{methods.map(value => <option key={value}>{value}</option>)}</select><button type="button" className="api-expand" onClick={() => setExpanded(previous => allExpanded ? previous.filter(id => !filtered.some(operation => operation.id === id)) : Array.from(new Set([...previous, ...filtered.map(operation => operation.id)])))} disabled={!filtered.length}>{allExpanded ? 'Collapse all' : 'Expand all'}</button></div>
        <div className="api-results-line"><span aria-live="polite">{filtered.length} of {operations.length} operations</span><span>Expand an endpoint to explore</span></div>
        {filtered.length === 0 && <div className="api-empty"><Icon name="search" size={28} /><h2>No endpoints found.</h2><p>Try a different path, description, or HTTP method.</p><button type="button" className="api-button" onClick={clearFilters}>Clear filters</button></div>}
        {apiGroups.map(group => { const groupOperations = filtered.filter(operation => operation.group === group.id); if (!groupOperations.length) return null; return <section className="api-group" id={group.id} key={group.id}><div className="api-group-heading"><div><h2>{group.name}<span>{groupOperations.length.toString().padStart(2, '0')}</span></h2><p>{group.description}</p></div><a href={`#${group.id}`} aria-label={`Link to ${group.name}`}>#</a></div><div className="api-endpoints">{groupOperations.map(operation => <Endpoint key={operation.id} operation={operation} expanded={expanded.includes(operation.id)} toggle={() => setExpanded(previous => previous.includes(operation.id) ? previous.filter(id => id !== operation.id) : [...previous, operation.id])} server={server} credentials={credentials} />)}</div></section>; })}
        <section className="api-guide" id="authentication"><p className="api-label">01 / access</p><h2>Authentication</h2><p>Use <code>BUTTER1-HMAC-SHA256</code> with a gateway access key. The Go SDK signs requests automatically. Keys carry <code>read</code>, <code>write</code>, <code>delete</code>, and <code>admin</code> scopes, plus an optional bucket allowlist. The explorer’s Authorize button uses the same signing format.</p><CodeBlock label="Request headers" code={'Authorization: BUTTER1-HMAC-SHA256 Credential=<key-id>, Signature=<hex-hmac>\nX-Butter-Date: <unix-timestamp-seconds>\nX-Butter-Content-SHA256: <hex-sha256-or-UNSIGNED-PAYLOAD>'} /><details className="api-guide-details"><summary>How to sign a request <Icon name="chevron" /></summary><p>Join these eight fields with newline characters, with no extra newline after the last field. Sign the UTF-8 result using HMAC-SHA256 with the secret as the key; encode the signature as lowercase hexadecimal.</p><CodeBlock label="Canonical request" code={'BUTTER1-HMAC-SHA256\n<UPPERCASE_METHOD>\n<escaped-path>\n<canonical-query>\n<X-Butter-Date>\n<X-Butter-Content-SHA256>\n<lowercase-content-type-or-empty>\n<Idempotency-Key-or-empty>'} /><p>Sort query keys and their values in byte order. Encode using Go’s <code>url.QueryEscape</code> rules (spaces become <code>+</code>), join with <code>&amp;</code>, and exclude <code>X-Butter-Signature</code>. Keep your clock within 300 seconds of the server. For no body, you can use the empty body’s SHA-256 or <code>UNSIGNED-PAYLOAD</code>.</p></details><div className="api-guide-grid"><div><h3>Public reads</h3><p><code>public-read</code> buckets allow anonymous GET and HEAD requests for objects and locators. Listing objects and changing data still require credentials.</p></div><div><h3>Presigned URLs</h3><p>Use the Go SDK’s <code>NewPresignClient</code> to create GET, HEAD, or PUT URLs offline. They expire within seven days. There is no HTTP presign endpoint.</p></div></div><details className="api-guide-details"><summary>Presigned URL parameters <Icon name="chevron" /></summary><div className="api-table-wrap"><table className="api-table"><tbody>{[['X-Butter-Credential', 'Access key ID.'], ['X-Butter-Expires', 'Unix expiry timestamp; at most seven days ahead.'], ['X-Butter-Signature', 'HMAC signature generated by the SDK.'], ['X-Butter-Content-Type', 'Optional PUT content type constraint.'], ['X-Butter-Max-Bytes', 'Optional PUT Content-Length ceiling.'], ['response-content-disposition', 'Optional GET response disposition override.']].map(([name, description]) => <tr key={name}><td><code>{name}</code></td><td>{description}</td></tr>)}</tbody></table></div><p>The signature uses the expiry in the date field, <code>UNSIGNED-PAYLOAD</code> as the hash, and empty Content-Type and Idempotency-Key fields. Scope and bucket restrictions still apply. A GET signature also works for HEAD.</p></details><p className="api-callout">For development, <code>Authorization: Bearer &lt;key-id&gt;.&lt;secret&gt;</code> works only when <code>BUTTER_ALLOW_BEARER=true</code>. Bearer authentication is off by default.</p></section>
        <section className="api-guide" id="usage"><p className="api-label">02 / working with the API</p><h2>Small requests. Large files.</h2><p>Read <code>GET /v1/project</code> for your instance’s active limits. These are the runtime defaults; gateway configuration can override them.</p><div className="api-table-wrap"><table className="api-table"><thead><tr><th>Limit</th><th>Self-hosted / serve</th><th>Vercel</th></tr></thead><tbody>{[['Single PUT', '64 MiB', '4 MiB'], ['Upload part', '32 MiB', '4 MiB'], ['Response slice', '16 MiB', '4 MiB'], ['Full-file streaming', 'Enabled', 'Disabled'], ['Streamed copy', 'No configured cap', '256 MiB'], ['Upload session lifetime', '6 hours', '6 hours']].map(row => <tr key={row[0]}>{row.map(cell => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table></div><div className="api-guide-grid"><div><h3>Upload → parts → complete</h3><p>Start a session, send each part using the latest token and returned <code>nextOffset</code>, then complete it. Encrypted uploads can require overlapping bytes. Abandoned parts expire; there is no abort endpoint.</p></div><div><h3>Download a slice</h3><p>Send <code>Range: bytes=0-1048575</code>. A 206 response includes <code>Content-Range</code>. Continue from its end to read the next slice. Object responses carry ETag, version, and locator headers.</p></div></div><details className="api-guide-details"><summary><span><span className="api-inline-method">OPTIONS</span> CORS preflight · any path</span><Icon name="chevron" /></summary><p>Set <code>BUTTER_CORS_ORIGINS</code> to this documentation site’s origin to use the browser explorer. An OPTIONS request with an allowed Origin returns <code>204</code> without authentication. The browser issues preflights automatically.</p><CodeBlock label="CORS response headers" code={'Access-Control-Allow-Origin: <allowed-origin>\nAccess-Control-Allow-Methods: GET, HEAD, PUT, POST, PATCH, DELETE\nAccess-Control-Allow-Headers: Authorization, Content-Type, Range, If-Match, If-None-Match, If-Modified-Since, Idempotency-Key, Upload-Offset, Butter-Upload-Token, X-Butter-Date, X-Butter-Content-SHA256, X-Butter-Encryption, X-Butter-Meta-*\nAccess-Control-Expose-Headers: ETag, Content-Range, Accept-Ranges, Content-Length, X-Butter-Request-Id, X-Butter-Locator, X-Butter-Version-Id, X-Butter-Encryption\nAccess-Control-Max-Age: 600\nVary: Origin'} /></details></section>
        <section className="api-guide" id="errors"><p className="api-label">03 / when something goes wrong</p><h2>Errors & status codes</h2><p>Errors use the JSON envelope below. Health-check failures use <code>{'{"status":"error","code":"…"}'}</code>; HEAD responses have no body. When <code>retryAfter</code> is positive, wait that many seconds before retrying.</p><CodeBlock code={JSON.stringify({ error: { code: 'NoSuchKey', message: 'The specified key does not exist.', requestId: 'aa1d8a90611ec5bf', retryAfter: 0 } }, null, 2)} /><details className="api-guide-details"><summary>All error codes <span>{errorCodes.length} entries <Icon name="chevron" /></span></summary><div className="api-table-wrap"><table className="api-table"><thead><tr><th>Status</th><th>Code</th><th>What to do</th></tr></thead><tbody>{errorCodes.map(([status, code, description]) => <tr key={`${status}-${code}`}><td><code>{status}</code></td><td><code>{code}</code></td><td>{description}</td></tr>)}</tbody></table></div></details></section>
        <section className="api-guide" id="schemas"><p className="api-label">04 / data shapes</p><h2>Schemas <span className="api-heading-count">{Object.keys(schemas).length}</span></h2><p>Request and response models used throughout the API. JSON field names are case-sensitive.</p><div className="api-schemas">{Object.entries(schemas).map(([name, schema]) => <details key={name}><summary><Icon name="code" /><code>{name}</code><span>object</span><Icon name="chevron" /></summary><div className="api-schema-body"><SchemaFields schema={schema} /><CodeBlock code={JSON.stringify(schema, null, 2)} label={`${name} · JSON Schema`} /></div></details>)}</div></section>
        <footer className="api-footer"><span>butterDB <span>/</span> storage that stays yours.</span><a href={`${gatewaySource}/tree/${sourceRevision}`} target="_blank" rel="noreferrer">Source <code>{sourceRevision.slice(0, 7)}</code> ↗</a><a href="#overview">Back to top ↑</a></footer>
      </main>
    </div>
    {authorize && <AuthDialog server={server} onClose={() => setAuthorize(false)} onSave={value => { setCredentials(value); setAuthorize(false); }} />}
  </div>;
}
