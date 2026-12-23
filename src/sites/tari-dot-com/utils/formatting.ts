const EXPLICIT_TIMEZONE_RE = /(?:Z|[+-]\d{2}:?\d{2}|\b(?:UTC|GMT)\b)\s*$/i;
const NUMERIC_EPOCH_RE = /^\d+$/;

export const parseBlockTimestampMs = (timestamp: string | number): number | null => {
    if (typeof timestamp === 'number') {
        if (!Number.isFinite(timestamp) || timestamp < 0) return null;
        return timestamp < 1e12 ? timestamp * 1000 : timestamp;
    }
    const trimmed = timestamp.trim();
    if (!trimmed) return null;

    if (NUMERIC_EPOCH_RE.test(trimmed)) {
        const numeric = Number(trimmed);
        if (!Number.isFinite(numeric)) return null;
        return trimmed.length <= 10 ? numeric * 1000 : numeric;
    }

    const candidate = EXPLICIT_TIMEZONE_RE.test(trimmed) ? trimmed : `${trimmed} UTC`;
    let parsed = Date.parse(candidate);
    if (!Number.isFinite(parsed) && !EXPLICIT_TIMEZONE_RE.test(trimmed)) {
        parsed = Date.parse(`${trimmed.replace(' ', 'T')}Z`);
    }
    return Number.isFinite(parsed) ? parsed : null;
};

export const timeAgo = (timestamp: string): string => {
    const timeInMilliseconds = parseBlockTimestampMs(timestamp);
    if (timeInMilliseconds === null) {
        return '0 sec';
    }
    const difference = Math.max(0, Date.now() - timeInMilliseconds);

    const seconds = Math.floor(difference / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
    if (minutes > 0) return `${minutes} min${minutes > 1 ? 's' : ''}`;
    return `${seconds} sec${seconds > 1 ? 's' : ''}`;
};

export const formatReward = (number: number): string => {
    if (number >= 1_000_000_000) {
        return `${(number / 1_000_000_000).toFixed(1)}B`;
    } else if (number >= 1_000_000) {
        return `${(number / 1_000_000).toFixed(1)}M`;
    } else if (number >= 100_000) {
        return `${(number / 1_000).toFixed(1)}K`;
    } else {
        return number.toLocaleString('en-US');
    }
};

export const formatBlockNumber = (number: string): string => {
    if (number.length > 3) {
        const formattedNumber = number.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1,');
        return formattedNumber;
    }
    return number;
};
