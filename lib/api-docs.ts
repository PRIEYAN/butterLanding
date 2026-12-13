export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type Schema = {
  type?: string;
  format?: string;
  description?: string;
  properties?: Record<string, Schema>;
  items?: Schema;
  required?: string[];
  enum?: (string | number)[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  additionalProperties?: boolean | Schema;
  $ref?: string;
};
export type Parameter = {
  name: string;
  in: 'path' | 'query' | 'header';
  description: string;
  required?: boolean;
  schema: Schema;
  example?: string;
};
export type ApiResponse = { description: string; schema?: string; example?: unknown; binary?: boolean; headers?: Record<string, string> };
export type Operation = {
  id: string;
  group: string;
  method: Method;
  path: string;
  summary: string;
  description: string;
  scope: string;
  public?: boolean;
  parameters: Parameter[];
  body?: { schema?: string; example?: unknown; binary?: boolean; description: string };
  responses: Record<string, ApiResponse>;
};

export const gatewaySource = 'https://github.com/PRIEYAN/butter-gateway';
export const sourceRevision = 'b83c019299ce75b601d1ad81e759e200217cceb1';
export const defaultServer = 'http://127.0.0.1:8787';
export const apiGroups = [
  { id: 'system', name: 'System', description: 'Check your connection and discover your project.' },
  { id: 'buckets', name: 'Buckets', description: 'Create a home for your files. Set access, encryption, and caching.' },
  { id: 'objects', name: 'Objects', description: 'Upload, retrieve, list, copy, and delete your files.' },
  { id: 'uploads', name: 'Upload sessions', description: 'Send large files in sequential parts, on any runtime.' },
  { id: 'locators', name: 'Locators', description: 'Read a specific object version directly by its locator.' },
];

const string = (description: string, extra: Partial<Schema> = {}): Schema => ({ type: 'string', description, ...extra });
const integer = (description: string, extra: Partial<Schema> = {}): Schema => ({ type: 'integer', format: 'int64', description, ...extra });
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const object = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const metadata: Schema = { type: 'object', additionalProperties: { type: 'string' }, description: 'User metadata; up to 2,048 combined UTF-8 bytes in names and values. The complete object record must also fit the wire format limit.' };
const objectKey = string('Nonempty UTF-8 object key, at most 1,024 bytes, with no control characters. Slashes are preserved.', { minLength: 1 });
const bucketName = string('3–63 lowercase letters, digits, dots, or hyphens. Start and end with a letter or digit. No consecutive dots, IP addresses, xn-- prefix, -s3alias suffix, or --ol-s3 suffix.', { minLength: 3, maxLength: 63 });
const bucketConfig = {
  policy: string('Object read policy. Listing still requires authentication.', { enum: ['private', 'public-read'] }),
  encryption: string('Default encryption for future writes.', { enum: ['tde1', 'none'] }),
  cacheMaxAge: integer('Default Cache-Control max-age, in seconds.', { minimum: 0 }),
};
const writeProperties = {
  contentType: string('Media type of the object.', { default: 'application/octet-stream' }),
  metadata,
  cacheControl: string('Stored Cache-Control header.'),
  contentDisposition: string('Stored Content-Disposition header.'),
  contentEncoding: string('Stored Content-Encoding header.'),
  contentLanguage: string('Stored Content-Language header.'),
  expires: string('Stored Expires header (HTTP date).'),
  encryption: string('Encryption override; omit to use the gateway and bucket defaults.', { enum: ['tde1', 'none'] }),
};
export const schemas: Record<string, Schema> = {
  Health: object({ status: string('Readiness state.', { enum: ['ok'] }) }, ['status']),
  HealthError: object({ status: string('Readiness state.', { enum: ['error'] }), code: string('Readiness error code.') }, ['status', 'code']),
  Limits: object({ maxPutBytes: integer('Maximum single PUT body.'), maxPartBytes: integer('Maximum upload part body.'), maxSliceBytes: integer('Maximum response slice.'), maxObjectBytes: integer('Maximum plaintext object size.') }, ['maxPutBytes', 'maxPartBytes', 'maxSliceBytes', 'maxObjectBytes']),
  Project: object({ name: string('Project name.'), registryChannelId: integer('Telegram registry channel ID.'), deploymentId: string('Deployment identifier.'), formatVersion: integer('Storage format version.'), keyFingerprint: string('Project key fingerprint.'), runtime: string('Runtime.', { enum: ['serve', 'vercel'] }), limits: ref('Limits') }, ['name', 'registryChannelId', 'deploymentId', 'formatVersion', 'keyFingerprint', 'runtime', 'limits']),
  Bucket: object({ name: bucketName, createdAt: string('Creation time.', { format: 'date-time' }), ...bucketConfig, objectCount: integer('Present when stats=true.'), storedBytes: integer('Stored bytes; present when stats=true.') }, ['name', 'createdAt', 'policy', 'encryption', 'cacheMaxAge']),
  BucketList: object({ buckets: { type: 'array', items: ref('Bucket') } }, ['buckets']),
  CreateBucket: object({ name: bucketName, policy: { ...bucketConfig.policy, default: 'private' }, encryption: { ...bucketConfig.encryption, default: 'tde1' }, cacheMaxAge: { ...bucketConfig.cacheMaxAge, default: 3600 } }, ['name']),
  UpdateBucket: object(bucketConfig),
  Object: object({ bucket: bucketName, key: objectKey, etag: string('Quoted MD5 of the full plaintext, including session uploads.'), size: integer('Plaintext size in bytes.'), contentType: string('Stored media type.'), encrypted: { type: 'boolean', description: 'Whether the stored bytes use TDE1.' }, versionId: string('Committed put message ID.'), locator: string('Opaque bl1_ locator for this version.'), url: string('Locator URL; private objects still require authentication.', { format: 'uri' }), lastModified: string('Commit time.', { format: 'date-time' }), metadata }, ['key', 'etag', 'size', 'encrypted', 'versionId', 'locator', 'lastModified']),
  ObjectList: object({ name: bucketName, prefix: string('Requested prefix.'), delimiter: string('Requested delimiter.'), startAfter: string('Requested exclusive start key, when supplied.'), keyCount: integer('Count of returned objects and common prefixes.'), maxKeys: integer('Page size.'), isTruncated: { type: 'boolean' }, contents: { type: 'array', items: ref('Object') }, commonPrefixes: { type: 'array', items: object({ prefix: string('Grouped prefix.') }, ['prefix']) }, continuationToken: string('Input continuation token, when supplied.'), nextContinuationToken: string('Pass to the next request when isTruncated=true.') }, ['name', 'prefix', 'delimiter', 'keyCount', 'maxKeys', 'isTruncated', 'contents', 'commonPrefixes']),
  DeleteObjects: object({ keys: { type: 'array', items: objectKey, minItems: 1, maxItems: 1000, description: 'Object keys to remove.' }, quiet: { type: 'boolean', default: false, description: 'Omit successful deletions from the response.' } }, ['keys']),
  DeleteResult: object({ deleted: { type: 'array', items: object({ key: objectKey }, ['key']) }, errors: { type: 'array', items: object({ key: objectKey, code: string('Error code.'), message: string('Error detail.') }, ['key', 'code', 'message']) } }, ['deleted', 'errors']),
  CopyObject: object({ key: objectKey, source: object({ bucket: bucketName, key: objectKey }, ['bucket', 'key']), metadataDirective: string('COPY preserves source metadata; REPLACE uses the supplied metadata.', { enum: ['COPY', 'REPLACE'], default: 'COPY' }), ...writeProperties }, ['key', 'source']),
  CreateUpload: object({ key: objectKey, size: integer('Total plaintext length in bytes. Required before uploading.', { minimum: 0 }), ...writeProperties }, ['key', 'size']),
  UploadSession: object({ uploadToken: string('Sealed but1_ token, bound to the creating access key.'), nextOffset: integer('Plaintext offset to send next.'), partBytes: integer('Maximum request body size for a part.'), expiresAt: string('Session expiry, default six hours.', { format: 'date-time' }) }, ['uploadToken', 'nextOffset', 'partBytes', 'expiresAt']),
  UploadProgress: object({ uploadToken: string('Replacement token. Use this for the next part or completion.'), nextOffset: integer('Next plaintext offset; may overlap the previous part.'), received: integer('Bytes received in this request.'), complete: { type: 'boolean', description: 'All bytes received; call the completion endpoint to commit.' } }, ['uploadToken', 'nextOffset', 'received', 'complete']),
  Error: object({ error: object({ code: string('Machine-readable error code.'), message: string('Human-readable message.'), requestId: string('Request identifier for diagnostics.'), retryAfter: integer('Seconds to wait before retrying; also sent in Retry-After when positive.') }, ['code', 'message', 'requestId', 'retryAfter']) }, ['error']),
};

const bucket: Parameter = { name: 'bucket', in: 'path', required: true, schema: bucketName, description: 'Bucket name.', example: 'photos' };
const key: Parameter = { name: 'key', in: 'path', required: true, schema: objectKey, description: 'Object key. Encode each path segment and preserve slashes.', example: 'users/42/avatar.jpg' };
const locator: Parameter = { name: 'locator', in: 'path', required: true, schema: { type: 'string' }, description: 'Use the locator returned by an upload, copy, or list response.', example: 'bl1_AAAAAHniOgEAACJsAAAiKw' };
const header = (name: string, description: string, example?: string, required = false): Parameter => ({ name, in: 'header', description, required, schema: { type: 'string' }, ...(example ? { example } : {}) });
const query = (name: string, description: string, schema: Schema = { type: 'string' }, example?: string): Parameter => ({ name, in: 'query', description, schema, ...(example ? { example } : {}) });
const idempotency = header('Idempotency-Key', 'Reuse the same key when retrying the same write. Applies to PUT, DELETE, and copy.');
const readHeaders = [header('Range', 'A byte range, capped by maxSliceBytes. For multiple ranges, only the first is served.', 'bytes=0-1048575'), header('If-None-Match', 'Return 304 if the ETag matches.'), header('If-Match', 'Return 412 if the ETag does not match.'), header('If-Modified-Since', 'HTTP date; return 304 if unchanged, when If-None-Match is absent.')];
const systemHeaders = ['Cache-Control', 'Content-Disposition', 'Content-Encoding', 'Content-Language', 'Expires'].map(name => header(name, `Store the ${name} header with the object.`));
const tokenHeader = header('Butter-Upload-Token', 'The latest sealed token returned by this session. Use the same access key that created it.', undefined, true);
const bucketExample = { name: 'photos', createdAt: '2026-11-17T10:00:00Z', policy: 'private', encryption: 'tde1', cacheMaxAge: 3600 };
const objectExample = { bucket: 'photos', key: 'users/42/avatar.jpg', etag: '"9b2cf535f27731c974343645a3985328"', size: 482113, contentType: 'image/jpeg', encrypted: true, versionId: '8812', locator: locator.example, url: `${defaultServer}/v1/objects/${locator.example}`, lastModified: '2026-11-17T10:03:20Z' };
const response = (description: string, schema?: string, example?: unknown): ApiResponse => ({ description, ...(schema ? { schema } : {}), ...(example !== undefined ? { example } : {}) });
const failure = (description: string): ApiResponse => response(description, 'Error');
const authErrors = { '401': failure('MissingAuthentication — credentials are required.'), '403': failure('AccessDenied, InvalidAccessKeyId, SignatureDoesNotMatch, or RequestExpired.') };
const unavailable = { '503': failure('SlowDown or a Telegram / project readiness error. Honor Retry-After when present.') };
const objectHeaders = { 'Content-Type': 'Stored media type, or application/octet-stream.', 'Content-Length': 'Response length in bytes.', 'ETag': 'Quoted plaintext MD5.', 'Last-Modified': 'Commit time as an HTTP date.', 'Accept-Ranges': 'bytes', 'X-Butter-Version-Id': 'Version identifier.', 'X-Butter-Locator': 'Locator for this version.', 'X-Butter-Encryption': 'tde1 or none', 'Cache-Control': 'Stored value or bucket default.', 'Content-Disposition': 'Stored value; potentially active content defaults to attachment.', 'Content-Encoding': 'Stored value, when present.', 'Content-Language': 'Stored value, when present.', 'Expires': 'Stored value, when present.', 'X-Butter-Meta-*': 'Stored user metadata headers, when present.' };
const readResponses = (head: boolean): Record<string, ApiResponse> => ({
  '200': { description: head ? 'Object headers, without a response body.' : 'Object bytes. Full responses larger than maxSliceBytes require BUTTER_STREAM_FULL=true.', ...(!head ? { binary: true } : {}), headers: objectHeaders },
  '206': { description: head ? 'Headers for the selected byte range; no body.' : 'Selected object bytes, capped by maxSliceBytes. Continue from Content-Range for the next slice.', ...(!head ? { binary: true } : {}), headers: { ...objectHeaders, 'Content-Range': 'bytes start-end/total' } },
  '304': response('Object has not changed; no body.'), ...authErrors,
  '404': failure('NoSuchBucket or NoSuchKey.'), '412': failure('PreconditionFailed — If-Match failed.'),
  '413': failure('ResponseTooLarge — send a Range header or enable full streaming.'),
  '416': { ...failure('InvalidRange — range is outside the object.'), headers: { 'Content-Range': 'bytes */total' } }, ...unavailable,
});

export const operations: Operation[] = [
  { id: 'health', group: 'system', method: 'GET', path: '/healthz', summary: 'Check gateway health', description: 'Check whether the gateway is ready to serve requests. No access key is required.', scope: 'Public', public: true, parameters: [], responses: { '200': response('Gateway is ready.', 'Health', { status: 'ok' }), '503': response('Gateway is not ready.', 'HealthError', { status: 'error', code: 'TelegramUnavailable' }) } },
  { id: 'get-project', group: 'system', method: 'GET', path: '/v1/project', summary: 'Get project information', description: 'Read the project identity, runtime, and active upload and download limits. Use these limits to choose between a single PUT and an upload session.', scope: 'Any key', parameters: [], responses: { '200': response('Project information and runtime limits.', 'Project', { name: 'my-app', registryChannelId: 2045000001, deploymentId: '6pzyoxbfwcf6ubwcq5gpvjg5c4', formatVersion: 2, keyFingerprint: 'bkf1_example', runtime: 'vercel', limits: { maxPutBytes: 4194304, maxPartBytes: 4194304, maxSliceBytes: 4194304, maxObjectBytes: 1992294400 } }), ...authErrors, ...unavailable } },
  { id: 'list-buckets', group: 'buckets', method: 'GET', path: '/v1/buckets', summary: 'List buckets', description: 'List live buckets visible to your access key. The result is filtered by the key’s bucket allowlist.', scope: 'Any key', parameters: [], responses: { '200': response('Accessible buckets.', 'BucketList', { buckets: [bucketExample] }), ...authErrors, ...unavailable } },
  { id: 'create-bucket', group: 'buckets', method: 'POST', path: '/v1/buckets', summary: 'Create a bucket', description: 'Create a bucket backed by a private Telegram channel. Defaults: private policy, TDE1 encryption, and a 3,600-second cache age. A project supports up to 100 live buckets.', scope: 'admin', parameters: [], body: { schema: 'CreateBucket', description: 'Name is required; configuration fields are optional.', example: { name: 'photos', policy: 'private', encryption: 'tde1', cacheMaxAge: 3600 } }, responses: { '201': response('Bucket created.', 'Bucket', bucketExample), '400': failure('InvalidBucketName or InvalidArgument.'), ...authErrors, '409': failure('BucketAlreadyExists or TooManyBuckets.'), ...unavailable } },
  { id: 'get-bucket', group: 'buckets', method: 'GET', path: '/v1/buckets/{bucket}', summary: 'Get bucket configuration', description: 'Read a bucket’s policy, encryption, and cache configuration. Request stats to include object count and stored bytes; this may warm the bucket index.', scope: 'read', parameters: [bucket, query('stats', 'Include objectCount and storedBytes.', { type: 'boolean', default: false }, 'true')], responses: { '200': response('Bucket configuration, optionally with statistics.', 'Bucket', { ...bucketExample, objectCount: 12, storedBytes: 5785356 }), ...authErrors, '404': failure('NoSuchBucket.'), ...unavailable } },
  { id: 'head-bucket', group: 'buckets', method: 'HEAD', path: '/v1/buckets/{bucket}', summary: 'Check whether a bucket exists', description: 'Check bucket access and existence. Returns the status and headers of the bucket lookup with no response body.', scope: 'read', parameters: [bucket, query('stats', 'Also calculate bucket statistics; HEAD still returns no body.', { type: 'boolean', default: false })], responses: { '200': response('Bucket exists and is accessible. No body.'), ...authErrors, '404': response('NoSuchBucket. No body.'), ...unavailable } },
  { id: 'update-bucket', group: 'buckets', method: 'PATCH', path: '/v1/buckets/{bucket}', summary: 'Update bucket configuration', description: 'Merge the supplied policy, encryption, or cache age into the existing configuration. Changing default encryption affects future writes.', scope: 'admin', parameters: [bucket], body: { schema: 'UpdateBucket', description: 'Supply the fields you want to change.', example: { policy: 'public-read', cacheMaxAge: 86400 } }, responses: { '200': response('Updated bucket.', 'Bucket', { ...bucketExample, policy: 'public-read', cacheMaxAge: 86400 }), '400': failure('InvalidArgument.'), ...authErrors, '404': failure('NoSuchBucket.'), ...unavailable } },
  { id: 'delete-bucket', group: 'buckets', method: 'DELETE', path: '/v1/buckets/{bucket}', summary: 'Delete an empty bucket', description: 'Remove an empty bucket from the registry and delete its Telegram channel. A bucket containing live objects cannot be deleted. A 204 with X-Butter-Warning means the registry removal succeeded but the channel needs manual cleanup.', scope: 'admin', parameters: [bucket], responses: { '204': { description: 'Bucket removed. No body.', headers: { 'X-Butter-Warning': 'Present if the Telegram channel could not be deleted.' } }, ...authErrors, '404': failure('NoSuchBucket.'), '409': failure('BucketNotEmpty.'), ...unavailable } },
  { id: 'list-objects', group: 'objects', method: 'GET', path: '/v1/buckets/{bucket}/objects', summary: 'List objects in a bucket', description: 'Browse objects in byte order of their keys, using S3 ListObjectsV2-style pagination. Listing always requires read permission, including in public-read buckets. Treat continuation tokens as opaque.', scope: 'read', parameters: [bucket, query('prefix', 'Return keys starting with this prefix.', undefined, 'users/42/'), query('delimiter', 'Group keys into commonPrefixes; usually /.', undefined, '/'), query('startAfter', 'Exclusive start key.'), query('continuationToken', 'Use nextContinuationToken from the previous page. Takes precedence over startAfter.'), query('maxKeys', 'Maximum number of objects and prefixes per page.', { type: 'integer', minimum: 1, maximum: 1000, default: 1000 }, '100'), query('fetchOwner', 'Accepted for compatibility; ignored.', { type: 'boolean' })], responses: { '200': response('A page of objects and common prefixes.', 'ObjectList', { name: 'photos', prefix: 'users/42/', delimiter: '/', keyCount: 2, maxKeys: 100, isTruncated: false, contents: [objectExample], commonPrefixes: [{ prefix: 'users/42/thumbs/' }] }), '400': failure('InvalidArgument — invalid maxKeys or continuation token.'), ...authErrors, '404': failure('NoSuchBucket.'), ...unavailable } },
  { id: 'put-object', group: 'objects', method: 'PUT', path: '/v1/buckets/{bucket}/objects/{key}', summary: 'Upload or replace an object', description: 'Send raw file bytes to create or replace a key. Reusing a key replaces its current version (last writer wins). Content-Length is required and the body must fit maxPutBytes. Conditional writes are best effort when concurrent writers race. Use an upload session for larger files.', scope: 'write', parameters: [bucket, key, header('Content-Length', 'Required byte length of the file; the browser sets this automatically.', undefined, true), header('X-Butter-Encryption', 'Optional encryption override: tde1 or none.'), header('X-Butter-Meta-*', 'Custom user metadata headers, e.g. X-Butter-Meta-owner. Up to 2,048 combined bytes.'), header('If-None-Match', 'Set to * to require that the key does not already exist.'), header('If-Match', 'Require the current ETag to match.'), idempotency, ...systemHeaders], body: { binary: true, description: 'Raw object bytes. Set Content-Type to the file’s media type.' }, responses: { '200': response('Committed object and its locator.', 'Object', objectExample), '400': failure('InvalidArgument, InvalidKey, MetadataTooLarge, or BadDigest.'), ...authErrors, '404': failure('NoSuchBucket.'), '412': failure('PreconditionFailed.'), '413': failure('RequestTooLarge or EntityTooLarge. Use an upload session.'), ...unavailable } },
  { id: 'get-object', group: 'objects', method: 'GET', path: '/v1/buckets/{bucket}/objects/{key}', summary: 'Download an object', description: 'Read the current object version. Supports conditional requests and byte ranges for streaming. Public-read buckets allow anonymous object reads; private buckets require a key or a presigned URL.', scope: 'read / public', public: true, parameters: [bucket, key, ...readHeaders], responses: readResponses(false) },
  { id: 'head-object', group: 'objects', method: 'HEAD', path: '/v1/buckets/{bucket}/objects/{key}', summary: 'Get object headers', description: 'Retrieve the same metadata and status as GET without downloading the body. Range and conditional headers also apply.', scope: 'read / public', public: true, parameters: [bucket, key, ...readHeaders], responses: readResponses(true) },
  { id: 'delete-object', group: 'objects', method: 'DELETE', path: '/v1/buckets/{bucket}/objects/{key}', summary: 'Delete an object', description: 'Delete the current object version. Deleting a missing key in an existing bucket also returns 204, making repeated deletion safe.', scope: 'delete', parameters: [bucket, key, idempotency], responses: { '204': response('Object deleted or already absent. No body.'), ...authErrors, '404': failure('NoSuchBucket.'), ...unavailable } },
  { id: 'delete-objects', group: 'objects', method: 'POST', path: '/v1/buckets/{bucket}/delete', summary: 'Delete multiple objects', description: 'Delete 1–1,000 keys in one request. Check the errors array even when the HTTP status is 200: individual deletions may fail. quiet=true omits successful keys from deleted.', scope: 'delete', parameters: [bucket], body: { schema: 'DeleteObjects', description: 'Keys to delete, with an optional quiet flag.', example: { keys: ['users/42/avatar.jpg', 'users/42/old-avatar.jpg'], quiet: false } }, responses: { '200': response('Per-key deletion results.', 'DeleteResult', { deleted: [{ key: 'users/42/avatar.jpg' }], errors: [] }), '400': failure('InvalidArgument — keys must contain 1–1,000 entries.'), ...authErrors, ...unavailable } },
  { id: 'copy-object', group: 'objects', method: 'POST', path: '/v1/buckets/{bucket}/copy', summary: 'Copy an object or replace metadata', description: 'Copy an object into the target bucket. Requires read access to the source and write access to the target. Use metadataDirective=REPLACE to change metadata, including when copying a key to itself. Streamed copies are subject to BUTTER_MAX_STREAM_COPY_BYTES.', scope: 'read + write', parameters: [bucket, idempotency], body: { schema: 'CopyObject', description: 'Destination key, source object, and optional replacement metadata.', example: { key: 'users/42/avatar-copy.jpg', source: { bucket: 'photos', key: 'users/42/avatar.jpg' }, metadataDirective: 'COPY' } }, responses: { '200': response('Copied object.', 'Object', { ...objectExample, key: 'users/42/avatar-copy.jpg' }), '400': failure('InvalidArgument, InvalidKey, or MetadataTooLarge.'), ...authErrors, '404': failure('NoSuchBucket or NoSuchKey.'), '413': failure('RequestTooLarge — streamed copy exceeds the configured limit.'), ...unavailable } },
  { id: 'create-upload', group: 'uploads', method: 'POST', path: '/v1/buckets/{bucket}/uploads', summary: 'Start an upload session', description: 'Start a large-file upload by declaring its total plaintext size. Save the returned token and use the same access key for every part and completion. Sessions expire after BUTTER_UPLOAD_TTL (six hours by default).', scope: 'write', parameters: [bucket], body: { schema: 'CreateUpload', description: 'Object key, total byte length, and optional metadata.', example: { key: 'videos/launch.mp4', size: 104857600, contentType: 'video/mp4', encryption: 'tde1' } }, responses: { '200': response('New upload session.', 'UploadSession', { uploadToken: 'but1_example', nextOffset: 0, partBytes: 4194304, expiresAt: '2026-11-17T16:03:20Z' }), '400': failure('InvalidArgument, InvalidKey, or MetadataTooLarge.'), ...authErrors, '404': failure('NoSuchBucket.'), '413': failure('EntityTooLarge.'), ...unavailable } },
  { id: 'upload-part', group: 'uploads', method: 'PATCH', path: '/v1/uploads', summary: 'Upload the next part', description: 'Send raw plaintext bytes starting at the last response’s nextOffset. Use the latest uploadToken each time. Parts are sequential and no larger than partBytes; the final part can be shorter. nextOffset may overlap bytes already sent, so never calculate it by adding received. Retrying a lost response with the old token and identical bytes is supported.', scope: 'write', parameters: [tokenHeader, { ...header('Upload-Offset', 'Exact nextOffset from the latest response.', '0', true), schema: { type: 'integer', minimum: 0 } }, header('Content-Length', 'Byte length of this part; the browser sets it automatically.')], body: { binary: true, description: 'The next file slice, starting at nextOffset. For manual testing, choose a file containing that slice.' }, responses: { '200': response('Updated token and resume offset.', 'UploadProgress', { uploadToken: 'but1_replacement_example', nextOffset: 3604480, received: 4194304, complete: false }), '400': failure('InvalidArgument — invalid offset or insufficient part bytes.'), ...authErrors, '404': failure('NoSuchUpload — invalid token.'), '409': { ...failure('UploadOffsetMismatch — use the expected offset.'), headers: { 'Upload-Offset': 'Expected plaintext resume offset.' } }, '410': failure('UploadExpired — start a new session.'), '413': failure('RequestTooLarge.'), ...unavailable } },
  { id: 'complete-upload', group: 'uploads', method: 'POST', path: '/v1/uploads/complete', summary: 'Complete an upload', description: 'Commit a fully uploaded file using the latest token after complete=true. The object becomes visible after this succeeds. Retrying completion returns the committed object. There is no abort endpoint; abandoned Telegram parts expire.', scope: 'write', parameters: [tokenHeader], responses: { '200': response('Committed object.', 'Object', { ...objectExample, key: 'videos/launch.mp4', size: 104857600, contentType: 'video/mp4' }), ...authErrors, '404': failure('NoSuchUpload.'), '409': failure('InvalidArgument — not all bytes have been uploaded.'), '410': failure('UploadExpired — start again.'), ...unavailable } },
  { id: 'get-locator', group: 'locators', method: 'GET', path: '/v1/objects/{locator}', summary: 'Download a version by locator', description: 'Read an object version directly using its bl1_ locator. Bucket policy and key permissions still apply. A locator stops working when its messages are deleted, including cleanup after replacement; it is not permanent version history.', scope: 'read / public', public: true, parameters: [locator, ...readHeaders], responses: readResponses(false) },
  { id: 'head-locator', group: 'locators', method: 'HEAD', path: '/v1/objects/{locator}', summary: 'Get version headers by locator', description: 'Read metadata for a locator without downloading object bytes. Uses the same authorization, conditional requests, and ranges as a locator GET.', scope: 'read / public', public: true, parameters: [locator, ...readHeaders], responses: readResponses(true) },
];

export const errorCodes = [
  ['400', 'InvalidArgument', 'Check the JSON, query parameters, headers, or upload part size.'],
  ['400', 'InvalidBucketName', 'Check the bucket naming rules.'],
  ['400', 'InvalidKey', 'Use a nonempty UTF-8 key of at most 1,024 bytes without control characters.'],
  ['400', 'MetadataTooLarge', 'Reduce user metadata or the complete object record size.'],
  ['400', 'BadDigest', 'The body does not match its signed SHA-256 hash.'],
  ['401', 'MissingAuthentication', 'Supply credentials for this resource.'],
  ['403', 'InvalidAccessKeyId', 'The key ID is not configured on the gateway.'],
  ['403', 'SignatureDoesNotMatch', 'Check the signing secret and canonical request.'],
  ['403', 'RequestExpired', 'Check your clock or generate a new presigned URL.'],
  ['403', 'AccessDenied', 'Check scope, bucket allowlist, and authorization format.'],
  ['404', 'NotFound / NoSuchBucket / NoSuchKey / NoSuchUpload', 'Check the route, resource name, locator, or upload token.'],
  ['405', 'MethodNotAllowed', 'Use a supported HTTP method for this path.'],
  ['409', 'BucketAlreadyExists / BucketNotEmpty / TooManyBuckets', 'Resolve the bucket conflict; projects support up to 100 live buckets.'],
  ['409', 'UploadOffsetMismatch', 'Resume at the Upload-Offset response header.'],
  ['409', 'InvalidArgument', 'Finish uploading every byte before completing the session.'],
  ['410', 'UploadExpired', 'Start a new upload session.'],
  ['412', 'PreconditionFailed', 'The object no longer satisfies the conditional request.'],
  ['413', 'EntityTooLarge / RequestTooLarge', 'Check object and request limits; use upload sessions for large files.'],
  ['413', 'ResponseTooLarge', 'Send a Range header, or enable full streaming.'],
  ['416', 'InvalidRange', 'Request a byte range inside the object.'],
  ['500', 'KeyUnavailable / InternalError', 'Check the bucket key or report the requestId.'],
  ['503', 'SlowDown', 'Wait the number of seconds in Retry-After before retrying.'],
  ['503', 'TelegramUnavailable', 'Retry when Telegram is reachable.'],
  ['503', 'SessionRevoked', 'Initialize a new Telegram session.'],
  ['503', 'ProjectAccountMismatch / ProjectKeyMismatch', 'Use the project owner’s session and matching project key.'],
  ['503', 'ProjectFormatTooNew', 'Update the gateway to support this storage format.'],
];

export const openApi = {
  openapi: '3.0.3',
  info: { title: 'ButterGateway API', version: 'v1', description: 'App-facing HTTP access to your butterDB storage. Authentication uses BUTTER1-HMAC-SHA256; a plain bearer token only works with BUTTER_ALLOW_BEARER=true. Public-read object and locator GET/HEAD operations also accept anonymous requests. Presigned URLs are generated offline with the Go SDK, not through a presign endpoint. CORS OPTIONS preflights on any path return 204 when Origin is allowed by BUTTER_CORS_ORIGINS. HEAD responses never include a body. Every response includes X-Butter-Request-Id.', 'x-source-revision': sourceRevision },
  servers: [{ url: defaultServer, description: 'Local self-hosted gateway' }],
  externalDocs: { url: `${gatewaySource}/blob/${sourceRevision}/docs/spec/gateway.md`, description: 'Gateway source specification' },
  tags: apiGroups.map(group => ({ name: group.id, description: group.description })),
  security: [{ ButterHMAC: [] as string[] }],
  paths: Object.fromEntries(Array.from(new Set(operations.map(op => op.path))).map(path => [path, Object.fromEntries(operations.filter(op => op.path === path).map(op => [op.method.toLowerCase(), {
    operationId: op.id, tags: [op.group], summary: op.summary, description: `${op.description}\n\nRequired scope: ${op.scope}.`,
    security: op.id === 'health' ? [] : [...(op.public ? [{}] : []), { ButterHMAC: [] }, { DevelopmentBearer: [] }, ...(op.public || op.id === 'put-object' ? [{ PresignedCredential: [], PresignedExpiry: [], PresignedSignature: [] }] : [])],
    parameters: [...op.parameters, ...(op.id !== 'health' ? [header('X-Butter-Date', 'Unix timestamp in seconds, required for HMAC authentication. Maximum clock skew: 300 seconds.'), header('X-Butter-Content-SHA256', 'Hex SHA-256 of the body or UNSIGNED-PAYLOAD, required for HMAC authentication.')] : [])].map(parameter => ({ ...parameter, ...(parameter.example !== undefined ? { example: parameter.schema.type === 'integer' ? Number(parameter.example) : parameter.schema.type === 'boolean' ? parameter.example === 'true' : parameter.example } : {}) })),
    ...(op.body ? { requestBody: { required: true, description: op.body.description, content: { [op.body.binary ? 'application/octet-stream' : 'application/json']: { schema: op.body.binary ? { type: 'string', format: 'binary' } : ref(op.body.schema!), ...(op.body.example !== undefined ? { example: op.body.example } : {}) } } } } : {}),
    responses: Object.fromEntries(Object.entries({ ...op.responses, ...(op.id !== 'health' ? { '500': failure('KeyUnavailable or InternalError.') } : {}) }).map(([status, result]) => [status, {
      description: result.description,
      headers: Object.fromEntries(Object.entries({ 'X-Butter-Request-Id': 'Request identifier.', ...result.headers }).map(([name, description]) => [name, { description, schema: { type: 'string' } }])),
      ...(op.method !== 'HEAD' && (result.schema || result.binary) ? { content: { [result.binary ? 'application/octet-stream' : 'application/json']: { schema: result.binary ? { type: 'string', format: 'binary' } : ref(result.schema!), ...(result.example !== undefined ? { example: result.example } : {}) } } } : {}),
    }])),
  }]))])),
  components: {
    schemas,
    securitySchemes: {
      ButterHMAC: { type: 'apiKey', in: 'header', name: 'Authorization', description: 'BUTTER1-HMAC-SHA256 Credential=<key-id>, Signature=<hex HMAC-SHA256>. Also requires X-Butter-Date and X-Butter-Content-SHA256. Sign the algorithm, method, escaped path, canonical query, date, payload hash, lowercase Content-Type, and Idempotency-Key joined by newlines. Sort query keys and values and encode them as Go url.QueryEscape (spaces become +). Exclude X-Butter-Signature from the canonical query.' },
      DevelopmentBearer: { type: 'http', scheme: 'bearer', description: '<key-id>.<secret>; only enabled when BUTTER_ALLOW_BEARER=true.' },
      PresignedCredential: { type: 'apiKey', in: 'query', name: 'X-Butter-Credential', description: 'Access key ID; generated offline with the Go SDK.' },
      PresignedExpiry: { type: 'apiKey', in: 'query', name: 'X-Butter-Expires', description: 'Unix expiry timestamp, at most seven days ahead.' },
      PresignedSignature: { type: 'apiKey', in: 'query', name: 'X-Butter-Signature', description: 'Presigned HMAC signature. PUT URLs may bind X-Butter-Content-Type and X-Butter-Max-Bytes. GET URLs may bind response-content-disposition.' },
    },
  },
};
