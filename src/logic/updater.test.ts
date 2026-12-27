import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNewerVersion,
  normalizeRepoSlug,
  parseLatestRelease,
  parseReleaseFromManifest,
} from './updater';

test('normalizeRepoSlug accepts owner/repo and full GitHub URLs and rejects invalid values', () => {
  assert.equal(normalizeRepoSlug('jan/marse-os'), 'jan/marse-os');
  assert.equal(
    normalizeRepoSlug('https://github.com/jan/marse-os.git'),
    'jan/marse-os'
  );
  assert.equal(normalizeRepoSlug('https://github.com/jan/marse-os/'), 'jan/marse-os');
  assert.equal(normalizeRepoSlug(''), null);
  assert.equal(normalizeRepoSlug('only-one-part'), null);
  assert.equal(normalizeRepoSlug('a/b/c'), null);
});

test('isNewerVersion compares semantic and build versions accurately', () => {
  assert.equal(isNewerVersion('1.0.2', '1.0.1'), true);
  assert.equal(isNewerVersion('v1.0.10', '1.0.2'), true);
  assert.equal(isNewerVersion('1.1.0', '1.0.99'), true);
  assert.equal(isNewerVersion('1.0.2', '1.0.2'), false);
  assert.equal(isNewerVersion('1.0.1', '1.0.2'), false);
});

test('parseLatestRelease extracts APK download link and version cleanly', () => {
  const release = parseLatestRelease({
    tag_name: 'v1.0.5',
    published_at: '2026-12-27T10:00:00Z',
    body: 'Nové funkcie pre Marse OS',
    html_url: 'https://github.com/jan/marse-os/releases/tag/v1.0.5',
    assets: [
      {
        name: 'checksums.txt',
        browser_download_url: 'https://example.com/checksums.txt',
      },
      {
        name: 'MarseOS-AndroidTV.apk',
        browser_download_url: 'https://example.com/MarseOS-AndroidTV.apk',
      },
    ],
  });

  assert.ok(release);
  assert.equal(release.version, '1.0.5');
  assert.equal(release.apkName, 'MarseOS-AndroidTV.apk');
  assert.equal(release.apkUrl, 'https://example.com/MarseOS-AndroidTV.apk');

  assert.equal(parseLatestRelease({}), null);
});

test('parseReleaseFromManifest parses native/manifest release payloads safely', () => {
  const parsed = parseReleaseFromManifest({
    version: '1.0.7',
    tagName: 'v1.0.7',
    publishedAt: '2026-12-27T14:00:00Z',
    notes: 'Oprava aktualizácií bez API limitu',
    apkName: 'MarseOS-AndroidTV.apk',
    apkUrl: 'https://github.com/markub7b/Marse-OS/releases/download/v1.0.7/MarseOS-AndroidTV.apk',
    releaseUrl: 'https://github.com/markub7b/Marse-OS/releases/tag/v1.0.7',
  });

  assert.ok(parsed);
  assert.equal(parsed.version, '1.0.7');
  assert.equal(parsed.tagName, 'v1.0.7');
  assert.equal(
    parsed.apkUrl,
    'https://github.com/markub7b/Marse-OS/releases/download/v1.0.7/MarseOS-AndroidTV.apk'
  );

  // Rejects non-https apkUrl
  const insecure = parseReleaseFromManifest({
    version: '1.0.8',
    apkUrl: 'http://evil.example/a.apk',
  });
  assert.ok(insecure);
  assert.equal(insecure.apkUrl, null);
  assert.equal(parseReleaseFromManifest({}), null);
});
