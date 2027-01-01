const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');

function parseBinaryResponse(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

function readPngSize(buffer) {
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buffer.length >= 24, 'Ukuran buffer PNG terlalu kecil');
  assert.deepEqual(buffer.subarray(0, 8), pngSignature, 'Header PNG tidak valid');
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

describe('Aset statis PWA (manifest & ikon)', () => {
  test('GET /manifest.webmanifest mengembalikan 200 dengan Content-Type dan metadata yang valid', async () => {
    const response = await request(app).get('/manifest.webmanifest').expect(200);

    assert.match(
      response.headers['content-type'],
      /^application\/manifest\+json(?:\s*;|$)/i,
    );

    const manifest = JSON.parse(response.text);
    assert.equal(manifest.name, 'Bookmark & Snippet Vault');
    assert.equal(manifest.short_name, 'Vault');
    assert.ok(
      typeof manifest.description === 'string' &&
        manifest.description.trim().length > 0,
    );
    assert.equal(manifest.lang, 'id');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
    assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);

    assert.ok(Array.isArray(manifest.icons));
    assert.ok(
      manifest.icons.some(
        (icon) =>
          icon.src === '/icons/icon-192.png' &&
          icon.sizes === '192x192' &&
          icon.type === 'image/png' &&
          icon.purpose === 'any',
      ),
      'Manifest harus mencantumkan ikon 192x192 purpose any',
    );
    assert.ok(
      manifest.icons.some(
        (icon) =>
          icon.src === '/icons/icon-512.png' &&
          icon.sizes === '512x512' &&
          icon.type === 'image/png' &&
          icon.purpose === 'any',
      ),
      'Manifest harus mencantumkan ikon 512x512 purpose any',
    );
    assert.ok(
      manifest.icons.some(
        (icon) =>
          icon.src === '/icons/icon-maskable-512.png' &&
          icon.sizes === '512x512' &&
          icon.type === 'image/png' &&
          icon.purpose === 'maskable',
      ),
      'Manifest harus mencantumkan ikon 512x512 purpose maskable',
    );
  });

  test('semua ikon PWA dapat diakses (200) dengan dimensi dan tipe MIME sesuai', async () => {
    const svgRes = await request(app).get('/icons/icon.svg').expect(200);
    assert.match(svgRes.headers['content-type'], /^image\/svg\+xml(?:\s*;|$)/i);
    assert.match(svgRes.body.toString('utf8'), /<svg\b/i);

    const pngExpectations = [
      { path: '/icons/icon-192.png', size: 192 },
      { path: '/icons/icon-512.png', size: 512 },
      { path: '/icons/icon-maskable-512.png', size: 512 },
    ];

    for (const item of pngExpectations) {
      const response = await request(app)
        .get(item.path)
        .buffer(true)
        .parse(parseBinaryResponse)
        .expect(200);

      assert.match(response.headers['content-type'], /^image\/png(?:\s*;|$)/i);
      const { width, height } = readPngSize(response.body);
      assert.equal(width, item.size, `Lebar ${item.path} harus ${item.size}px`);
      assert.equal(height, item.size, `Tinggi ${item.path} harus ${item.size}px`);
    }
  });

  test('semua font self-host dapat diakses (200) dengan Content-Type font/woff2', async () => {
    const fontPaths = [
      '/fonts/instrument-sans-variable.woff2',
      '/fonts/instrument-serif-regular.woff2',
      '/fonts/instrument-serif-italic.woff2',
      '/fonts/jetbrains-mono-variable.woff2',
    ];

    for (const fontPath of fontPaths) {
      const response = await request(app)
        .get(fontPath)
        .buffer(true)
        .parse(parseBinaryResponse)
        .expect(200);

      assert.match(
        response.headers['content-type'],
        /^font\/woff2(?:\s*;|$)/i,
        `${fontPath} harus bertipe font/woff2`,
      );
      assert.ok(response.body.length > 0, `${fontPath} tidak boleh kosong`);
      assert.equal(
        response.body.subarray(0, 4).toString('ascii'),
        'wOF2',
        `${fontPath} harus berformat WOFF2`,
      );
    }
  });

  test('index.html memuat link manifest, favicon, dan apple-touch-icon', async () => {
    const response = await request(app).get('/').expect(200);
    assert.match(response.headers['content-type'], /^text\/html(?:\s*;|$)/i);
    assert.match(
      response.text,
      /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"/i,
    );
    assert.match(
      response.text,
      /<link\s+rel="icon"\s+href="\/icons\/icon\.svg"/i,
    );
    assert.match(
      response.text,
      /<link\s+rel="apple-touch-icon"\s+href="\/icons\/icon-192\.png"/i,
    );
  });

  test('GET /sw.js mengembalikan 200 dengan Cache-Control: no-cache', async () => {
    const response = await request(app).get('/sw.js').expect(200);

    assert.match(
      response.headers['content-type'],
      /^(?:text|application)\/javascript(?:\s*;|$)/i,
    );
    assert.equal(response.headers['cache-control'], 'no-cache');
    assert.match(response.text, /SKIP_WAITING/);
  });

  test('static middleware tidak mengganggu route /api/*', async () => {
    const health = await request(app).get('/api/health').expect(200);
    assert.deepEqual(health.body, { status: 'ok', db: 'ok' });

    const missingApi = await request(app)
      .get('/api/tidak-ada.webmanifest')
      .expect(404);
    assert.match(missingApi.headers['content-type'], /^application\/json(?:\s*;|$)/i);
    assert.deepEqual(missingApi.body, { error: 'Not found.' });
  });
});
