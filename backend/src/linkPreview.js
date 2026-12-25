const dns = require('node:dns');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const { TextDecoder } = require('node:util');

const DEFAULT_TIMEOUT_MS = 5000;
const OEMBED_TIMEOUT_MS = 2500;
const MAX_URL_LENGTH = 2048;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_OEMBED_BYTES = 128 * 1024;
const MAX_REDIRECTS = 3;
const MAX_TITLE_LENGTH = 300;
const MAX_SITE_NAME_LENGTH = 100;
const MAX_THUMBNAIL_LENGTH = 2048;
const USER_AGENT = 'BookmarkVaultLinkPreview/1.0';

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTML_CONTENT_TYPES = new Set(['text/html', 'application/xhtml+xml']);
const JSON_CONTENT_TYPES = new Set(['application/json', 'text/json']);

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.home.arpa',
  '.lan',
  '.localdomain',
];

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  middot: '·',
  bull: '•',
};

class LinkPreviewError extends Error {
  constructor(message, { status = 502, code = 'fetch_failed' } = {}) {
    super(message);
    this.name = 'LinkPreviewError';
    this.status = status;
    this.code = code;
  }
}

function createTimeoutError() {
  return new LinkPreviewError('Timed out while fetching link metadata.', {
    status: 504,
    code: 'timeout',
  });
}

function createBlockedError(message = 'URL is not allowed.') {
  return new LinkPreviewError(message, { status: 400, code: 'blocked_url' });
}

function createInvalidError(message = 'A valid http or https URL is required.') {
  return new LinkPreviewError(message, { status: 400, code: 'invalid_url' });
}

function parseIpv4(address) {
  const parts = address.split('.');

  if (parts.length !== 4) return null;

  const octets = parts.map((part) =>
    /^\d{1,3}$/.test(part) ? Number(part) : Number.NaN,
  );

  if (octets.some((octet) => octet < 0 || octet > 255)) return null;

  return octets;
}

function isPublicIpv4(address) {
  const octets = parseIpv4(address);
  if (!octets) return false;

  const [first, second, third] = octets;

  if (first === 0 || first === 10 || first === 127) return false;
  if (first === 100 && second >= 64 && second <= 127) return false;
  if (first === 169 && second === 254) return false;
  if (first === 172 && second >= 16 && second <= 31) return false;
  if (first === 192 && second === 0 && third === 0) return false;
  if (first === 192 && second === 0 && third === 2) return false;
  if (first === 192 && second === 88 && third === 99) return false;
  if (first === 192 && second === 168) return false;
  if (first === 198 && (second === 18 || second === 19)) return false;
  if (first === 198 && second === 51 && third === 100) return false;
  if (first === 203 && second === 0 && third === 113) return false;
  if (first >= 224) return false;

  return true;
}

function parseIpv6(address) {
  let text = address.toLowerCase().split('%')[0];
  if (!text.includes(':')) return null;

  const doubleColonIndex = text.indexOf('::');
  if (
    doubleColonIndex !== -1 &&
    text.indexOf('::', doubleColonIndex + 2) !== -1
  ) {
    return null;
  }

  const leftText =
    doubleColonIndex === -1 ? text : text.slice(0, doubleColonIndex);
  const rightText =
    doubleColonIndex === -1 ? null : text.slice(doubleColonIndex + 2);

  const toGroups = (segment) => {
    if (segment === '') return [];

    const rawGroups = segment.split(':');
    const groups = [];

    for (let index = 0; index < rawGroups.length; index += 1) {
      const rawGroup = rawGroups[index];
      if (!rawGroup) return null;

      if (rawGroup.includes('.')) {
        if (index !== rawGroups.length - 1) return null;

        const octets = parseIpv4(rawGroup);
        if (!octets) return null;

        groups.push(
          ((octets[0] << 8) | octets[1]).toString(16),
          ((octets[2] << 8) | octets[3]).toString(16),
        );
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(rawGroup)) return null;
        groups.push(rawGroup);
      }
    }

    return groups;
  };

  const leftGroups = toGroups(leftText);
  const rightGroups = rightText === null ? null : toGroups(rightText);
  if (!leftGroups || (rightText !== null && !rightGroups)) return null;

  let groups;

  if (doubleColonIndex === -1) {
    if (leftGroups.length !== 8) return null;
    groups = leftGroups;
  } else {
    const totalGroups = leftGroups.length + rightGroups.length;
    if (totalGroups >= 8) return null;

    groups = [
      ...leftGroups,
      ...Array.from({ length: 8 - totalGroups }, () => '0'),
      ...rightGroups,
    ];
  }

  return groups.map((group) => Number.parseInt(group, 16));
}

function ipv4FromHextets(high, low) {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
}

function isPublicIpv6(address) {
  const groups = parseIpv6(address);
  if (!groups) return false;

  // IPv4-mapped addresses (::ffff:0:0/96).
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    return isPublicIpv4(ipv4FromHextets(groups[6], groups[7]));
  }

  // IPv4-compatible addresses (::/96) are deprecated and must not be used.
  if (groups.slice(0, 6).every((group) => group === 0)) return false;

  // NAT64 well-known prefix (64:ff9b::/96).
  if (
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0
  ) {
    return isPublicIpv4(ipv4FromHextets(groups[6], groups[7]));
  }

  // Only global unicast addresses (2000::/3) are allowed from here on.
  if (groups[0] < 0x2000 || groups[0] > 0x3fff) return false;

  // 6to4 (2002::/16): validate the embedded IPv4 address.
  if (groups[0] === 0x2002) {
    return isPublicIpv4(ipv4FromHextets(groups[1], groups[2]));
  }

  // Teredo (2001::/32).
  if (groups[0] === 0x2001 && groups[1] === 0x0000) return false;

  // Documentation (2001:db8::/32) and benchmarking (2001:2::/48).
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return false;
  if (groups[0] === 0x2001 && groups[1] === 0x0002 && groups[2] === 0) {
    return false;
  }

  // ORCHID and ORCHIDv2 (2001:10::/28, 2001:20::/28).
  if (
    groups[0] === 0x2001 &&
    ((groups[1] >= 0x0010 && groups[1] <= 0x001f) ||
      (groups[1] >= 0x0020 && groups[1] <= 0x002f))
  ) {
    return false;
  }

  // Documentation (3fff::/20).
  if (groups[0] === 0x3fff && (groups[1] & 0xf000) === 0) return false;

  return true;
}

function isPublicIpAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return isPublicIpv4(address);
  if (family === 6) return isPublicIpv6(address);
  return false;
}

function normalizeHostname(hostname) {
  let host = String(hostname || '')
    .trim()
    .toLowerCase();

  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }

  return host.replace(/\.$/, '');
}

function isBlockedHostname(hostname) {
  const host = normalizeHostname(hostname);
  if (!host) return true;
  if (host === 'localhost') return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return true;
  }
  if (!host.includes('.') && net.isIP(host) === 0) return true;
  return false;
}

function parseHttpUrl(value) {
  if (typeof value !== 'string') throw createInvalidError();

  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) throw createInvalidError();

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw createInvalidError();
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw createInvalidError();
  }

  if (url.username || url.password) {
    throw createBlockedError('URLs with credentials are not allowed.');
  }

  const host = normalizeHostname(url.hostname);
  if (isBlockedHostname(host)) throw createBlockedError();

  if (net.isIP(host) !== 0 && !isPublicIpAddress(host)) {
    throw createBlockedError();
  }

  url.hash = '';
  return { url, host };
}

function normalizeLinkUrl(value) {
  return parseHttpUrl(value).url.toString();
}

function withTimeout(promise, milliseconds, createError) {
  if (milliseconds <= 0) return Promise.reject(createError());

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(createError()), milliseconds);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function resolvePublicTarget(value, deadline) {
  const { url, host } = parseHttpUrl(
    value instanceof URL ? value.toString() : value,
  );

  const remaining = deadline - Date.now();
  if (remaining <= 0) throw createTimeoutError();

  if (net.isIP(host) !== 0) {
    return {
      url,
      host,
      addresses: [{ address: host, family: net.isIP(host) }],
    };
  }

  let records;
  try {
    records = await withTimeout(
      dns.promises.lookup(host, { all: true, verbatim: true }),
      remaining,
      createTimeoutError,
    );
  } catch (error) {
    if (error instanceof LinkPreviewError) throw error;
    throw new LinkPreviewError('DNS lookup failed.', {
      status: 502,
      code: 'dns_failed',
    });
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new LinkPreviewError('DNS lookup returned no addresses.', {
      status: 502,
      code: 'dns_failed',
    });
  }

  if (records.some((record) => !isPublicIpAddress(record.address))) {
    throw createBlockedError();
  }

  const seen = new Set();
  const addresses = records
    .filter((record) => {
      if (seen.has(record.address)) return false;
      seen.add(record.address);
      return true;
    })
    .sort((first, second) => first.family - second.family);

  if (addresses.length === 0) {
    throw createBlockedError();
  }

  return { url, host, addresses };
}

function decodeHtmlEntities(value) {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi,
    (match, entity) => {
      if (entity.startsWith('#')) {
        const isHex = entity[1]?.toLowerCase() === 'x';
        const codePoint = Number.parseInt(
          entity.slice(isHex ? 2 : 1),
          isHex ? 16 : 10,
        );

        if (
          !Number.isInteger(codePoint) ||
          codePoint <= 0 ||
          codePoint > 0x10ffff ||
          (codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return match;
        }

        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return match;
        }
      }

      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    },
  );
}

function cleanText(value, maxLength, { stripTags = false, decode = true } = {}) {
  if (typeof value !== 'string') return null;

  let text = value;
  if (stripTags) text = text.replace(/<[^>]*>/g, ' ');
  if (decode) text = decodeHtmlEntities(text);

  text = text
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return null;

  const characters = Array.from(text);
  if (characters.length > maxLength) {
    return `${characters.slice(0, maxLength - 1).join('').trimEnd()}…`;
  }

  return text;
}

function parseAttributes(source) {
  const attributes = {};
  const body = source
    .replace(/^<\s*meta\b/i, '')
    .replace(/\/?>$/, '');
  const pattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match;
  while ((match = pattern.exec(body)) !== null) {
    const name = match[1].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(attributes, name)) continue;

    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    attributes[name] = decodeHtmlEntities(rawValue);
  }

  return attributes;
}

function resolveThumbnailUrl(value, baseUrl) {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_THUMBNAIL_LENGTH) return null;

  let url;
  try {
    url = new URL(trimmed, baseUrl);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.href.length > MAX_THUMBNAIL_LENGTH) return null;

  const host = normalizeHostname(url.hostname);
  if (isBlockedHostname(host)) return null;
  if (net.isIP(host) !== 0 && !isPublicIpAddress(host)) return null;

  return url.href;
}

function extractMetadata(html, finalUrl) {
  const source = typeof html === 'string' ? html : '';
  const meta = {};

  const metaTags =
    source.match(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) ?? [];

  for (const tag of metaTags) {
    const attributes = parseAttributes(tag);
    const key = (
      attributes.property ||
      attributes.name ||
      attributes.itemprop ||
      ''
    )
      .trim()
      .toLowerCase();
    const content = attributes.content;

    if (!key || typeof content !== 'string' || !content.trim()) continue;
    if (Object.prototype.hasOwnProperty.call(meta, key)) continue;

    meta[key] = content;
  }

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(source);
  const rawTitle = titleMatch ? titleMatch[1] : '';

  const pickTitle = () => {
    const candidates = [meta['og:title'], meta['twitter:title'], rawTitle];

    for (const candidate of candidates) {
      const text = cleanText(candidate, MAX_TITLE_LENGTH, {
        stripTags: true,
      });
      if (text) return text;
    }

    return null;
  };

  let siteName = null;
  for (const candidate of [meta['og:site_name'], meta['application-name']]) {
    const text = cleanText(candidate, MAX_SITE_NAME_LENGTH);
    if (text) {
      siteName = text;
      break;
    }
  }

  const ogType = (meta['og:type'] || '').toLowerCase();
  const twitterCard = (meta['twitter:card'] || '').toLowerCase();
  const isVideo =
    ogType.startsWith('video') ||
    Boolean(
      meta['og:video'] ||
        meta['og:video:url'] ||
        meta['og:video:secure_url'] ||
        meta['twitter:player'],
    ) ||
    twitterCard === 'player';

  let thumbnailUrl = null;
  for (const candidate of [
    meta['og:image:secure_url'],
    meta['og:image'],
    meta['og:image:url'],
    meta['twitter:image'],
    meta['twitter:image:src'],
  ]) {
    const resolved = resolveThumbnailUrl(candidate, finalUrl);
    if (resolved) {
      thumbnailUrl = resolved;
      break;
    }
  }

  return {
    title: pickTitle(),
    siteName,
    kind: isVideo ? 'video' : 'website',
    thumbnailUrl,
  };
}

function parseVideoId(value, pattern) {
  if (typeof value !== 'string') return null;
  const match = pattern.exec(value);
  return match ? match[1] : null;
}

function detectVideoProvider(url) {
  const host = normalizeHostname(url.hostname);
  const path = url.pathname || '/';

  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com'
  ) {
    let videoId = null;

    if (host === 'youtu.be') {
      videoId = parseVideoId(path, /^\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    } else if (path === '/watch') {
      videoId = url.searchParams.get('v');
    } else {
      videoId = parseVideoId(
        path,
        /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/,
      );
    }

    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

      return {
        provider: 'youtube',
        label: 'YouTube',
        oembedUrl: `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }
  }

  if (
    host === 'vimeo.com' ||
    host === 'www.vimeo.com' ||
    host === 'player.vimeo.com'
  ) {
    const videoId = parseVideoId(path, /\/(\d{6,})(?:\/|$)/);

    if (videoId) {
      const canonicalUrl = `https://vimeo.com/${videoId}`;

      return {
        provider: 'vimeo',
        label: 'Vimeo',
        oembedUrl: `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonicalUrl)}`,
        thumbnailUrl: null,
      };
    }
  }

  if (
    host === 'dailymotion.com' ||
    host === 'www.dailymotion.com' ||
    host === 'dai.ly' ||
    host === 'www.dai.ly'
  ) {
    let videoId = null;

    if (host === 'dai.ly' || host === 'www.dai.ly') {
      videoId = parseVideoId(path, /^\/([A-Za-z0-9]+)(?:\/|$)/);
    } else {
      videoId = parseVideoId(
        path,
        /^\/(?:embed\/)?video\/([A-Za-z0-9]+)(?:\/|$)/,
      );
      if (!videoId) {
        videoId = parseVideoId(path, /^\/embed\/([A-Za-z0-9]+)(?:\/|$)/);
      }
    }

    if (videoId) {
      const canonicalUrl = `https://www.dailymotion.com/video/${videoId}`;

      return {
        provider: 'dailymotion',
        label: 'Dailymotion',
        oembedUrl: `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
        thumbnailUrl: null,
      };
    }
  }

  return null;
}

function decodeResponseBody(buffer, contentTypeHeader) {
  const charsetMatch =
    /charset\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i.exec(
      contentTypeHeader || '',
    );
  const label = (
    charsetMatch?.[1] ||
    charsetMatch?.[2] ||
    charsetMatch?.[3] ||
    'utf-8'
  )
    .trim()
    .toLowerCase();

  try {
    return new TextDecoder(label, { fatal: false }).decode(buffer);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  }
}

function mapRequestError(error) {
  if (error instanceof LinkPreviewError) return error;

  if (error?.code === 'ETIMEDOUT' || error?.code === 'ESOCKETTIMEDOUT') {
    return createTimeoutError();
  }

  return new LinkPreviewError('Failed to fetch remote resource.', {
    status: 502,
    code: 'fetch_failed',
  });
}

function requestOnce(target, { deadline, maxBytes, accept, isSupportedContentType }) {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reject(createTimeoutError());
      return;
    }

    let settled = false;
    let request;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      request?.destroy();
      reject(createTimeoutError());
    }, remaining);

    const finishResolve = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const finishReject = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    };

    const port = target.url.port
      ? Number(target.url.port)
      : target.url.protocol === 'https:'
        ? 443
        : 80;

    const options = {
      hostname: target.addresses[0].address,
      port,
      path: `${target.url.pathname || '/'}${target.url.search}`,
      method: 'GET',
      agent: false,
      headers: {
        Host: target.url.host,
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': 'id,en;q=0.8',
        'Accept-Encoding': 'identity',
        Connection: 'close',
      },
    };

    if (target.url.protocol === 'https:' && net.isIP(target.host) === 0) {
      options.servername = target.host;
    }

    const transport = target.url.protocol === 'https:' ? https : http;

    try {
      request = transport.request(options);
    } catch (error) {
      finishReject(mapRequestError(error));
      return;
    }

    request.on('error', (error) => {
      finishReject(mapRequestError(error));
    });

    request.on('response', (response) => {
      const statusCode = response.statusCode || 0;

      if (REDIRECT_STATUSES.has(statusCode)) {
        const location = response.headers.location;
        response.resume();

        if (!location) {
          finishReject(
            new LinkPreviewError('Redirect response has no location.', {
              status: 502,
              code: 'fetch_failed',
            }),
          );
          return;
        }

        finishResolve({ redirect: true, location, statusCode });
        return;
      }

      if (statusCode < 200 || statusCode >= 300) {
        response.resume();
        finishReject(
          new LinkPreviewError(`Remote responded with status ${statusCode}.`, {
            status: 502,
            code: 'upstream_status',
          }),
        );
        return;
      }

      const contentTypeHeader = Array.isArray(response.headers['content-type'])
        ? response.headers['content-type'][0]
        : response.headers['content-type'] || '';
      const contentType = contentTypeHeader.split(';')[0].trim().toLowerCase();

      if (!isSupportedContentType(contentType)) {
        response.resume();
        finishReject(
          new LinkPreviewError('Unsupported content type.', {
            status: 502,
            code: 'unsupported_content_type',
          }),
        );
        return;
      }

      const contentEncoding = String(
        response.headers['content-encoding'] || '',
      )
        .trim()
        .toLowerCase();

      if (contentEncoding && contentEncoding !== 'identity') {
        response.resume();
        finishReject(
          new LinkPreviewError('Unsupported content encoding.', {
            status: 502,
            code: 'unsupported_content_encoding',
          }),
        );
        return;
      }

      const chunks = [];
      let totalBytes = 0;

      const finishBody = (truncated) => {
        const buffer = Buffer.concat(chunks, totalBytes);
        finishResolve({
          redirect: false,
          statusCode,
          contentType,
          truncated,
          text: decodeResponseBody(buffer, contentTypeHeader),
        });
      };

      response.on('data', (chunk) => {
        if (settled) return;

        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        const remainingBytes = maxBytes - totalBytes;

        if (buffer.length > remainingBytes) {
          if (remainingBytes > 0) {
            chunks.push(buffer.subarray(0, remainingBytes));
            totalBytes += remainingBytes;
          }

          finishBody(true);
          response.destroy();
          return;
        }

        chunks.push(buffer);
        totalBytes += buffer.length;
      });

      response.on('end', () => {
        if (!settled) finishBody(false);
      });

      response.on('aborted', () => {
        finishReject(
          new LinkPreviewError('Response was aborted.', {
            status: 502,
            code: 'fetch_failed',
          }),
        );
      });

      response.on('error', (error) => {
        finishReject(mapRequestError(error));
      });
    });

    request.end();
  });
}

async function fetchResource(
  inputUrl,
  { deadline, maxBytes, accept, isSupportedContentType },
) {
  let currentUrl = inputUrl instanceof URL ? inputUrl.toString() : inputUrl;

  for (let redirectCount = 0; ; redirectCount += 1) {
    let target;
    try {
      target = await resolvePublicTarget(currentUrl, deadline);
    } catch (error) {
      if (
        redirectCount > 0 &&
        error instanceof LinkPreviewError &&
        (error.code === 'blocked_url' || error.code === 'invalid_url')
      ) {
        throw new LinkPreviewError('Redirect target is not allowed.', {
          status: 502,
          code: 'blocked_redirect',
        });
      }
      throw error;
    }

    const response = await requestOnce(target, {
      deadline,
      maxBytes,
      accept,
      isSupportedContentType,
    });

    if (!response.redirect) {
      return { ...response, finalUrl: target.url.toString() };
    }

    if (redirectCount >= MAX_REDIRECTS) {
      throw new LinkPreviewError('Too many redirects.', {
        status: 502,
        code: 'too_many_redirects',
      });
    }

    try {
      currentUrl = new URL(response.location, target.url).toString();
    } catch {
      throw new LinkPreviewError('Redirect location is invalid.', {
        status: 502,
        code: 'fetch_failed',
      });
    }
  }
}

async function fetchOEmbed(provider, deadline) {
  const oembedDeadline = Math.min(deadline, Date.now() + OEMBED_TIMEOUT_MS);
  const response = await fetchResource(provider.oembedUrl, {
    deadline: oembedDeadline,
    maxBytes: MAX_OEMBED_BYTES,
    accept: 'application/json',
    isSupportedContentType: (contentType) =>
      JSON_CONTENT_TYPES.has(contentType),
  });

  try {
    const data = JSON.parse(response.text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function fetchLinkPreview(rawUrl) {
  const requestedUrl = normalizeLinkUrl(rawUrl);
  const { url } = parseHttpUrl(requestedUrl);
  const provider = detectVideoProvider(url);
  const deadline = Date.now() + DEFAULT_TIMEOUT_MS;

  if (provider) {
    try {
      const data = await fetchOEmbed(provider, deadline);

      if (data) {
        const title = cleanText(
          typeof data.title === 'string' ? data.title : '',
          MAX_TITLE_LENGTH,
        );
        const thumbnailUrl =
          resolveThumbnailUrl(
            typeof data.thumbnail_url === 'string' ? data.thumbnail_url : '',
            provider.oembedUrl,
          ) || provider.thumbnailUrl;

        if (title || thumbnailUrl) {
          return {
            requestedUrl,
            finalUrl: requestedUrl,
            title,
            siteName: provider.label,
            kind: 'video',
            provider: provider.provider,
            thumbnailUrl: thumbnailUrl || null,
          };
        }
      }
    } catch {
      // Fall back to the public page metadata.
    }
  }

  const resource = await fetchResource(requestedUrl, {
    deadline,
    maxBytes: MAX_RESPONSE_BYTES,
    accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
    isSupportedContentType: (contentType) =>
      HTML_CONTENT_TYPES.has(contentType),
  });

  const metadata = extractMetadata(resource.text, resource.finalUrl);

  return {
    requestedUrl,
    finalUrl: resource.finalUrl,
    title: metadata.title,
    siteName: provider ? provider.label : metadata.siteName,
    kind: provider || metadata.kind === 'video' ? 'video' : 'website',
    provider: provider ? provider.provider : null,
    thumbnailUrl: metadata.thumbnailUrl || provider?.thumbnailUrl || null,
  };
}

module.exports = {
  LinkPreviewError,
  normalizeLinkUrl,
  isPublicIpAddress,
  extractMetadata,
  detectVideoProvider,
  fetchLinkPreview,
};
