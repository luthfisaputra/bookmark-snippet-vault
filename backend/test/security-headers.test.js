const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const config = require('../src/config');
const {
  CONTENT_SECURITY_POLICY,
  buildSecurityHeaders,
} = require('../src/security');

const EXPECTED_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

function assertSecurityHeaders(headers) {
  assert.equal(headers['content-security-policy'], EXPECTED_CSP);
  assert.ok(
    !headers['content-security-policy'].includes('unsafe-inline'),
    'CSP tidak boleh memuat unsafe-inline',
  );
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.ok(headers['referrer-policy']);
  assert.ok(headers['permissions-policy']);
}

describe('Security headers & CSP', () => {
  test('respons HTML memuat security headers dan CSP ketat tanpa unsafe-inline', async () => {
    const response = await request(app).get('/').expect(200);

    assert.match(response.headers['content-type'], /^text\/html(?:\s*;|$)/i);
    assertSecurityHeaders(response.headers);
    assert.equal(response.headers['content-security-policy'], CONTENT_SECURITY_POLICY);
    assert.ok(!response.headers['x-powered-by']);
  });

  test('respons API memuat security headers yang sama', async () => {
    const response = await request(app).get('/api/health').expect(200);

    assert.deepEqual(response.body, { status: 'ok', db: 'ok' });
    assertSecurityHeaders(response.headers);
  });

  test('aset statis, service worker, manifest, dan font tetap melayani dengan security headers', async () => {
    const paths = [
      '/js/theme-init.js',
      '/sw.js',
      '/manifest.webmanifest',
      '/fonts/instrument-sans-variable.woff2',
    ];

    for (const assetPath of paths) {
      const response = await request(app).get(assetPath);
      assert.equal(response.status, 200, `${assetPath} harus 200`);
      assertSecurityHeaders(response.headers);
    }
  });

  test('HSTS hanya dikirim pada lingkungan production', () => {
    const productionHeaders = buildSecurityHeaders({ nodeEnv: 'production' });
    assert.equal(
      productionHeaders['Strict-Transport-Security'],
      'max-age=31536000; includeSubDomains',
    );

    const developmentHeaders = buildSecurityHeaders({ nodeEnv: 'development' });
    assert.equal(developmentHeaders['Strict-Transport-Security'], undefined);
  });

  test('index.html tidak lagi memuat inline script tema dan memuat theme-init.js sebelum CSS', async () => {
    const response = await request(app).get('/').expect(200);
    const html = response.text;

    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'Inline script harus dihapus');
    const themeInitIndex = html.indexOf('<script src="/js/theme-init.js"></script>');
    const stylesheetIndex = html.indexOf('<link rel="stylesheet" href="style.css"');
    assert.ok(themeInitIndex >= 0, 'theme-init.js harus dimuat di index.html');
    assert.ok(
      stylesheetIndex > themeInitIndex,
      'theme-init.js harus dimuat sebelum stylesheet',
    );
  });

  test('service worker mem-precache theme-init.js dan menaikkan versi cache', async () => {
    const response = await request(app).get('/sw.js').expect(200);
    assert.match(response.text, /const CACHE_VERSION = 'v13';/);
    assert.match(response.text, /['"]\/js\/theme-init\.js['"]/);
  });
});

describe('Pemeriksaan Origin/Referer (CSRF)', () => {
  test('POST lintas-origin ditolak 403 dengan pesan Bahasa Indonesia', async () => {
    const response = await request(app)
      .post('/api/items')
      .set('Origin', 'https://evil.example')
      .send({ title: 'Test' })
      .expect(403);

    assert.match(response.headers['content-type'], /^application\/json(?:\s*;|$)/i);
    assert.deepEqual(response.body, {
      error: 'Permintaan lintas-origin ditolak.',
    });
  });

  test('POST dengan Referer lintas-origin ditolak 403', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Referer', 'https://evil.example/form')
      .send({ email: 'a@example.com', password: 'salah-sekali' })
      .expect(403);

    assert.deepEqual(response.body, {
      error: 'Permintaan lintas-origin ditolak.',
    });
  });

  test('POST dengan Origin null ditolak 403', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'null')
      .send({})
      .expect(403);

    assert.deepEqual(response.body, {
      error: 'Permintaan lintas-origin ditolak.',
    });
  });

  test('POST same-origin lolos pemeriksaan Origin dan mencapai route API', async () => {
    const origin = new URL(config.appBaseUrl).origin;
    const response = await request(app)
      .post('/api/items')
      .set('Origin', origin)
      .send({ title: 'Test' });

    // Tanpa sesi, route /api/items mengembalikan 401; bukan 403 dari CSRF.
    assert.equal(response.status, 401);
  });

  test('POST dengan Referer same-origin lolos pemeriksaan CSRF', async () => {
    const origin = new URL(config.appBaseUrl).origin;
    const response = await request(app)
      .post('/api/items')
      .set('Referer', `${origin}/`)
      .send({ title: 'Test' });

    assert.equal(response.status, 401);
  });

  test('POST tanpa Origin/Referer (klien non-browser) tetap diproses route', async () => {
    const response = await request(app)
      .post('/api/items')
      .send({ title: 'Test' });

    assert.equal(response.status, 401);
  });

  test('GET tetap diizinkan meski ada Origin lintas-origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example')
      .expect(200);

    assert.deepEqual(response.body, { status: 'ok', db: 'ok' });
  });
});
