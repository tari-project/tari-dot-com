import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { getPlatform, getSafeExternalUrl, useDownloadUniverse } from './useDownloadUniverse';
import type { Exchange } from '@/sites/exchange/types/exchange';

vi.mock('@next/third-parties/google', () => ({
    sendGTMEvent: vi.fn(),
}));

describe('getSafeExternalUrl', () => {
    it('allows valid http and https URLs', () => {
        expect(getSafeExternalUrl('https://airdrop.tari.com/download?ref=1')).toBe(
            'https://airdrop.tari.com/download?ref=1',
        );
        expect(getSafeExternalUrl('  http://localhost:3000/file.dmg  ')).toBe('http://localhost:3000/file.dmg');
    });

    it('rejects dangerous schemes, control chars, and malformed URLs', () => {
        expect(getSafeExternalUrl('javascript:alert(1)')).toBeNull();
        expect(getSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
        expect(getSafeExternalUrl('vbscript:msgbox(1)')).toBeNull();
        expect(getSafeExternalUrl('https://example.com/\nfoo')).toBeNull();
        expect(getSafeExternalUrl('not-a-url')).toBeNull();
        expect(getSafeExternalUrl('')).toBeNull();
        expect(getSafeExternalUrl(undefined)).toBeNull();
    });
});

describe('getPlatform', () => {
    const originalUserAgent = window.navigator.userAgent;

    const setUserAgent = (ua: string) => {
        Object.defineProperty(window.navigator, 'userAgent', {
            value: ua,
            configurable: true,
        });
    };

    afterEach(() => {
        setUserAgent(originalUserAgent);
    });

    it('detects macOS, Windows, and desktop Linux accurately', () => {
        setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
        expect(getPlatform()).toBe('macos');

        setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
        expect(getPlatform()).toBe('windows');

        setUserAgent('Mozilla/5.0 (X11; Linux x86_64)');
        expect(getPlatform()).toBe('linux');
    });

    it('does not misclassify Android user agents as desktop Linux', () => {
        setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36');
        expect(getPlatform()).toBe('macos');
    });
});

describe('useDownloadUniverse', () => {
    let openSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    });

    afterEach(() => {
        openSpy.mockRestore();
    });

    it('opens valid exchange download links with noopener,noreferrer', () => {
        const exchange = {
            id: 'ex-1',
            name: 'ExampleEx',
            download_link_mac: 'https://partner.example/tari-mac.dmg',
            download_link_win: 'https://partner.example/tari-win.exe',
        } as Exchange;

        const { result } = renderHook(() => useDownloadUniverse(exchange));

        act(() => {
            result.current.handleDownload('macos');
        });
        expect(openSpy).toHaveBeenCalledWith('https://partner.example/tari-mac.dmg', '_blank', 'noopener,noreferrer');

        act(() => {
            result.current.handleDownload('windows');
        });
        expect(openSpy).toHaveBeenCalledWith('https://partner.example/tari-win.exe', '_blank', 'noopener,noreferrer');
    });

    it('rejects javascript: exchange download links and falls back safely to the official download endpoint', () => {
        const exchange = {
            id: 'ex-unsafe',
            name: 'UnsafeEx',
            download_link_mac: 'javascript:alert(document.domain)',
            download_link_win: 'data:text/html,evil',
        } as Exchange;

        const createdLinks: HTMLAnchorElement[] = [];
        const origCreateElement = document.createElement.bind(document);
        const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
            const el = origCreateElement(tagName);
            if (tagName === 'a') {
                vi.spyOn(el as HTMLAnchorElement, 'click').mockImplementation(() => undefined);
                createdLinks.push(el as HTMLAnchorElement);
            }
            return el;
        });

        try {
            const { result } = renderHook(() => useDownloadUniverse(exchange));

            act(() => {
                result.current.handleDownload('macos');
            });

            expect(openSpy).not.toHaveBeenCalled();
            expect(createdLinks).toHaveLength(1);
            expect(createdLinks[0].href).toContain('/macos?universeReferral=ex-unsafe');
        } finally {
            createSpy.mockRestore();
        }
    });
});
