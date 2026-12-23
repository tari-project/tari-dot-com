const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const HEX_BODY_RE = /^([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const IMAGE_EXTENSION_RE = /\.(svg|png|jpe?g)$/i;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function getValidHexColor(color: string, fallback: string = '#595959'): string {
    if (typeof color !== 'string') return fallback;
    // Match #RGB, #RGBA, #RRGGBB, #RRGGBBAA
    if (HEX_COLOR_RE.test(color)) return color;
    return fallback;
}

function hexToRgb(hex: string): [number, number, number] | null {
    if (typeof hex !== 'string') return null;
    const raw = hex.startsWith('#') ? hex.slice(1) : hex;
    if (!HEX_BODY_RE.test(raw)) return null;

    let rgbHex = raw;
    if (raw.length === 3 || raw.length === 4) {
        rgbHex = raw
            .slice(0, 3)
            .split('')
            .map((x) => x + x)
            .join('');
    } else if (raw.length === 8) {
        rgbHex = raw.slice(0, 6);
    }

    const num = parseInt(rgbHex, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function isColorDark(hex: string): boolean {
    const rgb = hexToRgb(hex);
    if (!rgb) return false;
    // Perceived luminance formula
    const [r, g, b] = rgb;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    return luminance < 150;
}

export function getTextColorForBg(hex: string): string {
    return isColorDark(hex) ? '#fff' : '#161616';
}

export function isValidImage(url?: string): boolean {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return false;

    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
        return false;
    }

    if (SCHEME_PREFIX_RE.test(trimmed)) {
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
                return false;
            }
            return IMAGE_EXTENSION_RE.test(parsed.pathname);
        } catch {
            return false;
        }
    }

    if (trimmed.includes(':')) {
        return false;
    }

    try {
        const parsed = new URL(trimmed, 'https://example.invalid');
        return IMAGE_EXTENSION_RE.test(parsed.pathname);
    } catch {
        return false;
    }
}
