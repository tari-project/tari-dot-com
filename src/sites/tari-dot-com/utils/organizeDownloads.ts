/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Download {
    url: string;
    path: string;
    size: string;
    lastModified: string;
    sha256: string | null;
    network: string;
    arch: string;
    os?: string;
}

export interface OrganizedDownloads {
    linux: Download[];
    osx: Download[];
    windows: Download[];
}

function extractNetworkAndArchitecture(path: string): { network: string; arch: string; os: string } {
    if (typeof path !== 'string' || !path) {
        return { network: '', arch: '', os: '' };
    }
    const parts = path.split('/');
    const os = parts[1] ?? '';
    const network = parts[2] ?? '';
    const fileName = (parts[parts.length - 1] ?? '').split(/[?#]/)[0] ?? '';
    const arch = fileName.split('-').pop()?.split('.')[0] || '';
    return { network, arch, os };
}

function normalizePlatformItems(items: unknown): Download[] {
    if (!Array.isArray(items)) return [];
    return items
        .filter((item): item is Record<string, any> => item !== null && typeof item === 'object')
        .map((item) => {
            const { network, arch, os } = extractNetworkAndArchitecture(item.path);
            return { ...item, network, arch, os } as Download;
        });
}

function isSha256Url(url: unknown): boolean {
    if (typeof url !== 'string' || !url) return true;
    const pathWithoutQuery = url.split(/[?#]/)[0] ?? '';
    return pathWithoutQuery.toLowerCase().endsWith('.sha256');
}

export function organizeDownloads(data: any): { downloadLinks: Download[]; organizedDownloads: OrganizedDownloads } {
    const linux = normalizePlatformItems(data?.['current/linux']);
    const osx = normalizePlatformItems(data?.['current/osx']);
    const windows = normalizePlatformItems(data?.['current/windows']);

    const organizedDownloads: OrganizedDownloads = { linux, osx, windows };
    const downloadLinks: Download[] = [...linux, ...osx, ...windows];

    return { downloadLinks, organizedDownloads };
}

export function getLatestDownload(organizedDownloads?: Partial<OrganizedDownloads> | null): {
    linux: { [key: string]: Download | null };
    osx: { [key: string]: Download | null };
    windows: { [key: string]: Download | null };
} {
    const getLatestByGroup = (downloads?: Download[]): { [key: string]: Download | null } => {
        if (!Array.isArray(downloads)) return {};
        const filteredDownloads = downloads.filter((download) => download && !isSha256Url(download.url));
        const grouped: Record<string, Download[]> = Object.create(null);
        for (const download of filteredDownloads) {
            const key = `${download.network}-${download.arch}`;
            if (!grouped[key]) {
                grouped[key] = [];
            }
            grouped[key].push(download);
        }

        const latestByGroup: { [key: string]: Download | null } = Object.create(null);
        for (const [key, group] of Object.entries(grouped)) {
            latestByGroup[key] = group.reduce((latest, current) => {
                const latestTime = Date.parse(latest.lastModified);
                const currentTime = Date.parse(current.lastModified);
                if (Number.isNaN(currentTime)) return latest;
                if (Number.isNaN(latestTime)) return current;
                return currentTime > latestTime ? current : latest;
            });
        }

        return latestByGroup;
    };

    return {
        linux: getLatestByGroup(organizedDownloads?.linux),
        osx: getLatestByGroup(organizedDownloads?.osx),
        windows: getLatestByGroup(organizedDownloads?.windows),
    };
}
