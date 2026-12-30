const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool } = require('./helpers/db');
const { createAuthenticatedUser, deleteUser } = require('./helpers/auth');
const {
  LinkPreviewError,
  normalizeLinkUrl,
  isPublicIpAddress,
  extractMetadata,
  detectVideoProvider,
  fetchLinkPreview,
} = require('../src/linkPreview');

describe('linkPreview - validasi URL dan IP', () => {
  test('normalizeLinkUrl menormalkan URL http/https dan menghapus hash', () => {
    assert.equal(
      normalizeLinkUrl('  https://Example.com:443/path?x=1#bagian  '),
      'https://example.com/path?x=1',
    );
    assert.equal(
      normalizeLinkUrl('http://example.com'),
      'http://example.com/',
    );
  });

  test('normalizeLinkUrl menolak skema non-http dan URL rusak', () => {
    for (const value of [
      'ftp://example.com/file',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'bukan-url',
      '',
      123,
    ]) {
      assert.throws(
        () => normalizeLinkUrl(value),
        (error) =>
          error instanceof LinkPreviewError &&
          error.code === 'invalid_url' &&
          error.status === 400,
      );
    }
  });

  test('normalizeLinkUrl memblokir host lokal, IP privat, dan kredensial', () => {
    for (const value of [
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.0.0.5',
      'http://192.168.1.10',
      'http://169.254.169.254',
      'http://[::1]',
      'http://intranet.local',
      'http://user:pass@example.com',
    ]) {
      assert.throws(
        () => normalizeLinkUrl(value),
        (error) =>
          error instanceof LinkPreviewError &&
          error.code === 'blocked_url' &&
          error.status === 400,
      );
    }
  });

  test('isPublicIpAddress membedakan IPv4/IPv6 publik dan privat', () => {
    assert.equal(isPublicIpAddress('8.8.8.8'), true);
    assert.equal(isPublicIpAddress('1.1.1.1'), true);
    assert.equal(isPublicIpAddress('2606:4700:4700::1111'), true);
    assert.equal(isPublicIpAddress('::ffff:8.8.8.8'), true);

    for (const address of [
      '10.0.0.1',
      '127.0.0.1',
      '169.254.1.1',
      '172.16.0.1',
      '192.168.0.1',
      '100.64.0.1',
      '224.0.0.1',
      '::1',
      'fe80::1',
      'fd00::1',
      '::ffff:192.168.1.1',
      'bukan-ip',
    ]) {
      assert.equal(isPublicIpAddress(address), false, address);
    }
  });

  test('fetchLinkPreview menolak host lokal tanpa melakukan jaringan', async () => {
    await assert.rejects(
      () => fetchLinkPreview('http://127.0.0.1/rahasia'),
      (error) =>
        error instanceof LinkPreviewError && error.code === 'blocked_url',
    );
  });
});

describe('linkPreview - parser metadata dan provider', () => {
  test('extractMetadata mengambil Open Graph dan menyelesaikan URL thumbnail relatif', () => {
    const html = `<!doctype html>
      <html>
        <head>
          <title>Judul Cadangan</title>
          <meta property="og:title" content="Judul &amp; OG" />
          <meta property="og:site_name" content='Situs Contoh'>
          <meta property="og:image" content="/images/thumb.png">
        </head>
      </html>`;

    const metadata = extractMetadata(html, 'https://example.com/artikel/1');
    assert.equal(metadata.title, 'Judul & OG');
    assert.equal(metadata.siteName, 'Situs Contoh');
    assert.equal(metadata.kind, 'website');
    assert.equal(
      metadata.thumbnailUrl,
      'https://example.com/images/thumb.png',
    );
  });

  test('extractMetadata memakai <title> sebagai fallback dan membersihkan teks', () => {
    const metadata = extractMetadata(
      '<title>  Halo   <b>Dunia</b> &#169;  </title>',
      'https://example.com',
    );
    assert.equal(metadata.title, 'Halo Dunia ©');
    assert.equal(metadata.siteName, null);
    assert.equal(metadata.thumbnailUrl, null);
  });

  test('extractMetadata mendeteksi video dan menolak thumbnail tidak aman', () => {
    const video = extractMetadata(
      `<meta property="og:type" content="video.movie">
       <meta property="og:title" content="Video Keren">
       <meta property="og:image" content="http://127.0.0.1/thumb.jpg">`,
      'https://example.com/watch',
    );
    assert.equal(video.kind, 'video');
    assert.equal(video.thumbnailUrl, null);

    const twitterPlayer = extractMetadata(
      `<meta name="twitter:card" content="player">
       <meta name="twitter:title" content="Player">
       <meta name="twitter:image" content="javascript:alert(1)">`,
      'https://example.com/watch',
    );
    assert.equal(twitterPlayer.kind, 'video');
    assert.equal(twitterPlayer.thumbnailUrl, null);
  });

  test('extractMetadata memotong judul yang terlalu panjang', () => {
    const metadata = extractMetadata(
      `<title>${'a'.repeat(400)}</title>`,
      'https://example.com',
    );
    assert.equal(Array.from(metadata.title).length, 300);
    assert.ok(metadata.title.endsWith('…'));
  });

  test('detectVideoProvider mengenali YouTube, Vimeo, dan Dailymotion', () => {
    const youtube = detectVideoProvider(
      new URL('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    );
    assert.equal(youtube.provider, 'youtube');
    assert.equal(youtube.label, 'YouTube');
    assert.equal(
      youtube.thumbnailUrl,
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    assert.match(youtube.oembedUrl, /youtube\.com\/oembed/);

    const youtuBe = detectVideoProvider(
      new URL('https://youtu.be/dQw4w9WgXcQ'),
    );
    assert.equal(youtuBe.provider, 'youtube');

    const shorts = detectVideoProvider(
      new URL('https://youtube.com/shorts/dQw4w9WgXcQ'),
    );
    assert.equal(shorts.provider, 'youtube');

    const vimeo = detectVideoProvider(
      new URL('https://vimeo.com/123456789'),
    );
    assert.equal(vimeo.provider, 'vimeo');

    const dailymotion = detectVideoProvider(
      new URL('https://www.dailymotion.com/video/x7tgad0'),
    );
    assert.equal(dailymotion.provider, 'dailymotion');

    const shortDailymotion = detectVideoProvider(
      new URL('https://dai.ly/x7tgad0'),
    );
    assert.equal(shortDailymotion.provider, 'dailymotion');

    assert.equal(
      detectVideoProvider(new URL('https://example.com/video')),
      null,
    );
    assert.equal(
      detectVideoProvider(new URL('https://youtube.com/watch?v=pendek')),
      null,
    );
  });
});

describe('linkPreview - route GET /api/link-preview (tanpa jaringan)', () => {
  let user;
  let client;

  beforeEach(async () => {
    const auth = await createAuthenticatedUser(app);
    user = auth.user;
    client = auth.client;
  });

  afterEach(async () => {
    if (user) {
      await deleteUser(user.id);
      user = null;
    }
  });

  after(() => pool.end());

  test('mewajibkan sesi sementara /api/health tetap publik', async () => {
    await request(app)
      .get('/api/link-preview?url=https://example.com')
      .expect(401);
    await request(app).get('/api/health').expect(200);
  });

  test('menolak parameter kosong, ganda, dan URL tidak valid', async () => {
    const missing = await client.get('/api/link-preview').expect(400);
    assert.match(missing.body.error, /valid http or https URL/i);

    await client.get('/api/link-preview?url=').expect(400);
    await client
      .get('/api/link-preview?url=ftp://example.com')
      .expect(400);
    await client
      .get('/api/link-preview?url=http://localhost:3000')
      .expect(400);
    await client
      .get('/api/link-preview?url=http://127.0.0.1')
      .expect(400);
    await client
      .get('/api/link-preview?url=http://user:pass@example.com')
      .expect(400);
    await client
      .get('/api/link-preview?url=https://example.com&url=https://example.org')
      .expect(400);
  });

  test('mengembalikan pesan blocked_url yang konsisten', async () => {
    const response = await client
      .get('/api/link-preview?url=http://192.168.1.1')
      .expect(400);
    assert.deepEqual(response.body, { error: 'URL is not allowed.' });
  });

  test('membatasi 20 permintaan per menit per pengguna', async () => {
    for (let i = 0; i < 20; i += 1) {
      await client.get('/api/link-preview?url=http://127.0.0.1').expect(400);
    }

    const limited = await client
      .get('/api/link-preview?url=http://127.0.0.1')
      .expect(429);
    assert.match(limited.headers['retry-after'], /^\d+$/);
    assert.ok(Number(limited.headers['retry-after']) > 0);
  });
});
