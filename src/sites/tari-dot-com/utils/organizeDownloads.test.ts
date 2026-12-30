import { describe, expect, it } from 'vitest';
import { getLatestDownload, organizeDownloads, type Download } from './organizeDownloads';

function makeItem(overrides: Partial<Download> = {}): Download {
    return {
        url: 'https://downloads.tari.com/current/linux/mainnet/minotari_node-1.0.0-x86_64.tar.gz',
        path: 'current/linux/mainnet/minotari_node-1.0.0-x86_64.tar.gz',
        size: '10 MB',
        lastModified: '2026-06-01T00:00:00Z',
        sha256: 'abc123',
        network: 'mainnet',
        arch: 'x86_64',
        ...overrides,
    };
}

describe('organizeDownloads', () => {
    it('handles missing or partial S3 platform buckets without throwing', () => {
        expect(organizeDownloads(null)).toEqual({
            downloadLinks: [],
            organizedDownloads: { linux: [], osx: [], windows: [] },
        });

        const partial = organizeDownloads({
            'current/linux': [
                {
                    url: 'https://downloads.tari.com/current/linux/mainnet/minotari-1.0.0-x86_64.tar.gz',
                    path: 'current/linux/mainnet/minotari-1.0.0-x86_64.tar.gz',
                    size: '12 MB',
                    lastModified: '2026-06-01T00:00:00Z',
                    sha256: null,
                },
                null,
            ],
        });

        expect(partial.downloadLinks).toHaveLength(1);
        expect(partial.organizedDownloads.linux[0]).toMatchObject({
            network: 'mainnet',
            arch: 'x86_64',
            os: 'linux',
        });
        expect(partial.organizedDownloads.osx).toEqual([]);
        expect(partial.organizedDownloads.windows).toEqual([]);
    });

    it('handles malformed or missing path fields safely', () => {
        const res = organizeDownloads({
            'current/windows': [
                {
                    url: 'https://downloads.tari.com/bin.zip',
                    path: undefined,
                    size: '1 MB',
                    lastModified: '2026-06-01T00:00:00Z',
                    sha256: null,
                },
            ],
        });
        expect(res.organizedDownloads.windows[0]).toMatchObject({ network: '', arch: '', os: '' });
    });
});

describe('getLatestDownload', () => {
    it('excludes .sha256 checksum files case-insensitively and with query strings', () => {
        const latest = getLatestDownload({
            linux: [
                makeItem({
                    url: 'https://downloads.tari.com/node-1.0.0-x86_64.tar.gz',
                    lastModified: '2026-06-01T00:00:00Z',
                }),
                makeItem({
                    url: 'https://downloads.tari.com/node-2.0.0-x86_64.tar.gz.SHA256',
                    lastModified: '2026-07-01T00:00:00Z',
                }),
                makeItem({
                    url: 'https://downloads.tari.com/node-3.0.0-x86_64.tar.gz.sha256?v=1',
                    lastModified: '2026-08-01T00:00:00Z',
                }),
            ],
            osx: [],
            windows: [],
        });

        expect(latest.linux['mainnet-x86_64']?.url).toBe('https://downloads.tari.com/node-1.0.0-x86_64.tar.gz');
    });

    it('never lets an invalid lastModified timestamp overwrite a valid latest release', () => {
        const validOlder = makeItem({
            url: 'https://downloads.tari.com/node-1.0.0.tar.gz',
            lastModified: '2026-05-01T00:00:00Z',
        });
        const validNewer = makeItem({
            url: 'https://downloads.tari.com/node-2.0.0.tar.gz',
            lastModified: '2026-06-01T00:00:00Z',
        });
        const invalidDate = makeItem({
            url: 'https://downloads.tari.com/node-corrupt.tar.gz',
            lastModified: 'not-a-valid-date',
        });

        const latestA = getLatestDownload({ linux: [validNewer, invalidDate, validOlder], osx: [], windows: [] });
        expect(latestA.linux['mainnet-x86_64']?.url).toBe('https://downloads.tari.com/node-2.0.0.tar.gz');

        const latestB = getLatestDownload({ linux: [invalidDate, validOlder, validNewer], osx: [], windows: [] });
        expect(latestB.linux['mainnet-x86_64']?.url).toBe('https://downloads.tari.com/node-2.0.0.tar.gz');
    });

    it('handles nullish input and prototype-sensitive keys safely', () => {
        expect(getLatestDownload(null)).toEqual({ linux: {}, osx: {}, windows: {} });

        const latest = getLatestDownload({
            linux: [makeItem({ network: '__proto__', arch: 'constructor' })],
            osx: [],
            windows: [],
        });

        expect(Object.getPrototypeOf(latest.linux)).toBeNull();
        expect(latest.linux['__proto__-constructor']?.url).toContain('minotari_node');
    });
});
