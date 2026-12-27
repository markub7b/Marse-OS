import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNewerVersion,
  normalizeRepoSlug,
  parseLatestRelease,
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
