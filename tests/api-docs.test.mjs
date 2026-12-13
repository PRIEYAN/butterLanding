import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function loadTypeScript(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

const { operations, openApi, schemas } = await loadTypeScript('../lib/api-docs.ts');
const { canonicalQuery, canonicalRequest, signRequest, prepareRequest, initialValues, serverOrigin } = await loadTypeScript('../lib/api-request.ts');
const operation = id => operations.find(item => item.id === id);

test('reference covers all gateway resource methods, including bucket and locator HEAD', () => {
  // Contract from butter-gateway HTTP handlers at b83c019.
  const expected = {
    '/healthz': ['GET'],
    '/v1/project': ['GET'],
    '/v1/buckets': ['GET', 'POST'],
    '/v1/buckets/{bucket}': ['GET', 'HEAD', 'PATCH', 'DELETE'],
    '/v1/buckets/{bucket}/objects': ['GET'],
    '/v1/buckets/{bucket}/objects/{key}': ['PUT', 'GET', 'HEAD', 'DELETE'],
    '/v1/buckets/{bucket}/delete': ['POST'],
    '/v1/buckets/{bucket}/copy': ['POST'],
    '/v1/buckets/{bucket}/uploads': ['POST'],
    '/v1/uploads': ['PATCH'],
    '/v1/uploads/complete': ['POST'],
    '/v1/objects/{locator}': ['GET', 'HEAD'],
  };
  const pairs = Object.entries(expected).flatMap(([path, methods]) => methods.map(method => `${method} ${path}`)).sort();
  assert.deepEqual(operations.map(item => `${item.method} ${item.path}`).sort(), pairs);
  assert.equal(new Set(operations.map(item => item.id)).size, pairs.length);
  assert.deepEqual(Object.entries(openApi.paths).flatMap(([path, methods]) => Object.keys(methods).map(method => `${method.toUpperCase()} ${path}`)).sort(), pairs);
});

test('OpenAPI references resolve and HEAD responses never advertise a body', () => {
  function walk(value) {
    if (!value || typeof value !== 'object') return;
    if ('$ref' in value) assert.ok(schemas[value.$ref.split('/').pop()], value.$ref);
    Object.values(value).forEach(walk);
  }
  walk(openApi);
  for (const [path, methods] of Object.entries(openApi.paths)) {
    for (const [method, endpoint] of Object.entries(methods)) {
      for (const match of path.matchAll(/\{([^}]+)\}/g)) assert.ok(endpoint.parameters.some(parameter => parameter.in === 'path' && parameter.name === match[1] && parameter.required));
      for (const parameter of endpoint.parameters) {
        if (parameter.example !== undefined && ['integer', 'boolean'].includes(parameter.schema.type)) assert.equal(typeof parameter.example, parameter.schema.type === 'integer' ? 'number' : 'boolean');
      }
      if (method === 'head') for (const response of Object.values(endpoint.responses)) assert.equal(response.content, undefined);
    }
  }
  assert.deepEqual(openApi.paths['/healthz'].get.security, []);
  assert.equal(openApi.paths['/v1/buckets/{bucket}/uploads'].post.responses['200'].content['application/json'].schema.$ref, '#/components/schemas/UploadSession');
});

test('request construction preserves nested UTF-8 keys and encodes query values', () => {
  const get = operation('get-object');
  const request = prepareRequest(get, 'https://gateway.example/base/', { ...initialValues(get), 'path:key': 'people/தமிழ் avatar?#.jpg', 'header:Range': 'bytes=0-99' }, '');
  assert.equal(request.url, 'https://gateway.example/base/v1/buckets/photos/objects/people/%E0%AE%A4%E0%AE%AE%E0%AE%BF%E0%AE%B4%E0%AF%8D%20avatar%3F%23.jpg');
  assert.deepEqual(request.headers, { Range: 'bytes=0-99' });
  const list = operation('list-objects');
  const listing = prepareRequest(list, 'http://127.0.0.1:8787', { ...initialValues(list), 'query:prefix': 'a & b/', 'query:maxKeys': '10' }, '');
  assert.equal(new URL(listing.url).searchParams.get('prefix'), 'a & b/');
  assert.throws(() => prepareRequest(get, 'http://localhost', { ...initialValues(get), 'path:key': 'a/../b' }, ''), /Dot-only/);
});

test('request validation catches missing values, invalid JSON, and invalid servers', () => {
  assert.throws(() => prepareRequest(operation('get-bucket'), 'http://localhost', {}, ''), /bucket is required/);
  assert.throws(() => prepareRequest(operation('create-bucket'), 'http://localhost', {}, '{bad'), /valid JSON object/);
  assert.throws(() => prepareRequest(operation('create-bucket'), 'http://localhost', {}, '[]'), /valid JSON object/);
  assert.throws(() => prepareRequest(operation('list-objects'), 'http://localhost', { 'path:bucket': 'photos', 'query:maxKeys': '1001' }, ''), /maxKeys/);
  assert.throws(() => prepareRequest(operation('get-bucket'), 'http://localhost', { 'path:bucket': 'photos', 'query:stats': 'yes' }, ''), /true or false/);
  for (const server of ['not a URL', 'javascript:alert(1)', 'https://user:secret@gateway.example', 'https://gateway.example?key=x']) assert.throws(() => serverOrigin(server));
});

test('file requests let the browser set Content-Length and keep the original bytes', () => {
  const put = operation('put-object');
  const file = new File(['raw bytes'], 'sample.txt', { type: 'text/plain' });
  const request = prepareRequest(put, 'http://localhost', initialValues(put), '', file);
  assert.equal(request.body, file);
  assert.equal(request.headers['Content-Type'], 'text/plain');
  assert.equal(request.headers['Content-Length'], undefined);
  assert.throws(() => prepareRequest(put, 'http://localhost', initialValues(put), ''), /Choose a file/);
});

test('HMAC signing follows the gateway canonical format and Go query escaping', async () => {
  const query = new URLSearchParams('z=~&a=a+b&a=%21%27%28%29%2A&X-Butter-Signature=excluded');
  assert.equal(canonicalQuery(query), 'a=%21%27%28%29%2A&a=a+b&z=~');
  const request = { method: 'PUT', url: 'https://gateway.example/v1/buckets/photos/objects/a%20b.jpg?z=~&a=a+b', headers: { 'Content-Type': 'IMAGE/JPEG', 'Idempotency-Key': 'upload-42' } };
  const canonical = 'BUTTER1-HMAC-SHA256\nPUT\n/v1/buckets/photos/objects/a%20b.jpg\na=a+b&z=~\n1763390000\nUNSIGNED-PAYLOAD\nimage/jpeg\nupload-42';
  assert.equal(canonicalRequest(request, '1763390000'), canonical);
  const credentials = { keyId: 'BKABCDEFGHIJKLMNOPQR', secret: 'a-test-secret-used-only-for-this-fixture' };
  const result = await signRequest(request, credentials, 1763390000000);
  const expected = createHmac('sha256', credentials.secret).update(canonical).digest('hex');
  assert.equal(result.headers.Authorization, `BUTTER1-HMAC-SHA256 Credential=${credentials.keyId}, Signature=${expected}`);
  assert.equal(result.headers['X-Butter-Date'], '1763390000');
  assert.equal(result.headers['X-Butter-Content-SHA256'], 'UNSIGNED-PAYLOAD');
  assert.equal(request.headers.Authorization, undefined, 'signing must not mutate the input');
});
