export type DownloadPlatform = 'windows' | 'macos' | 'linux';
import { sendGTMEvent } from '@next/third-parties/google';
import { useCallback } from 'react';
import { useUIStore } from '@/stores/useUiStore';
import { API_ENDPOINTS } from '@/config/api';
import type { Exchange } from '@/sites/exchange/types/exchange';

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

export const getSafeExternalUrl = (rawUrl?: string | null): string | null => {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return null;
        }
        return parsed.toString();
    } catch {
        return null;
    }
};

export const getPlatform = (): DownloadPlatform => {
    const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent : '';

    if (/Mac/i.test(userAgent)) {
        return 'macos';
    } else if (/Windows/i.test(userAgent)) {
        return 'windows';
    } else if (!/Android/i.test(userAgent) && /Linux/i.test(userAgent)) {
        return 'linux';
    } else {
        return 'macos';
    }
};

const checkIsMobile = () => {
    const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent : '';

    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
};

export const useDownloadUniverse = (exchange?: Exchange) => {
    const setIsLinux = useUIStore((state) => state.setIsLinux);

    const handleDownload = useCallback(
        (platform?: DownloadPlatform) => {
            if (!platform) {
                platform = getPlatform();
            }
            if (platform === 'linux') {
                setIsLinux(true);
                return;
            } else {
                setIsLinux(false);
            }

            const url = `${API_ENDPOINTS.MINER_DOWNLOAD}/${platform}?universeReferral=tari-dot-com`;
            const { download_link_mac: macLink, download_link_win: winLink } = exchange || {};

            sendGTMEvent({ event: 'download_button_clicked', platform: platform, exchange: exchange?.name });
            if (exchange) {
                const safeMacLink = platform === 'macos' ? getSafeExternalUrl(macLink) : null;
                if (safeMacLink) {
                    window.open(safeMacLink, '_blank', 'noopener,noreferrer');
                    return;
                }
                const safeWinLink = platform === 'windows' ? getSafeExternalUrl(winLink) : null;
                if (safeWinLink) {
                    window.open(safeWinLink, '_blank', 'noopener,noreferrer');
                    return;
                }
            }

            const formattedUrl = new URL(url);
            if (exchange?.id) {
                formattedUrl.searchParams.set('universeReferral', exchange.id);
            }

            try {
                // Then trigger the download directly
                const link = document.createElement('a');
                link.href = formattedUrl.toString();
                link.download = '';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } catch (error) {
                console.error('Download failed:', error);
                // Fallback to original method
                window.open(formattedUrl.toString(), '_blank', 'noopener,noreferrer');
            }
        },
        [exchange, setIsLinux],
    );

    const handleDownloadClick = (
        e:
            | React.MouseEvent<HTMLAnchorElement, MouseEvent>
            | React.MouseEvent<HTMLButtonElement, MouseEvent>
            | React.FormEvent<HTMLFormElement>,
        platform?: DownloadPlatform,
    ) => {
        const isMobile = checkIsMobile();

        if (!isMobile) {
            e.preventDefault();
            handleDownload(platform);
        }
    };

    return { handleDownload, handleDownloadClick };
};
