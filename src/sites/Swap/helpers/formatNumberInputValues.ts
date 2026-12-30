import { formatUnits } from 'viem';

export const formatNumberWithCommas = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined) {
        return '';
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
        return '';
    }

    const stringValue = String(value);

    // If the input is just a decimal point, return it as is to allow typing "0."
    if (stringValue === '.') {
        return '.';
    }

    const [integerPart, decimalPart] = stringValue.split('.');

    // Format the integer part with commas
    const formattedIntegerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    // Reconstruct the number with the decimal part if it exists
    if (decimalPart !== undefined) {
        return `${formattedIntegerPart}.${decimalPart}`;
    }

    return formattedIntegerPart;
};

export const cleanFormattedNumber = (value: string | null | undefined): string => {
    if (value === null || value === undefined) {
        return '';
    }
    return value.replace(/,/g, '');
};

/**
 * Strips formatting commas and accepts only non-negative decimal input.
 * Returns `null` when the value is not a valid amount the user can type.
 */
export const sanitizeNumberInput = (value: string | null | undefined): string | null => {
    if (value === null || value === undefined) {
        return null;
    }
    const cleaned = cleanFormattedNumber(value);
    if (!/^\d*\.?\d*$/.test(cleaned)) {
        return null;
    }
    if (cleaned !== '.' && Number.isNaN(Number(cleaned))) {
        return null;
    }
    return cleaned;
};

/**
 * Returns true only when the typed amount is a positive number greater than the
 * wallet's raw balance. `0n` is falsy, so the balance check must compare against
 * `undefined` explicitly: a zero balance means "insufficient" for any positive amount.
 *
 * Uses exact arbitrary-precision decimal scaling instead of `parseUnits` so inputs
 * with more fractional digits than `decimals` are never silently rounded down
 * (e.g. `"0.0000001"` vs `0n` at 6 decimals or `"1.0000001"` vs `1_000_000n`).
 */
export const isInsufficientBalance = (
    amountStr: string | null | undefined,
    rawBalance: bigint | undefined,
    decimals: number | undefined,
): boolean => {
    const cleanAmount = cleanFormattedNumber(amountStr).trim();
    if (
        rawBalance === undefined ||
        decimals === undefined ||
        !Number.isInteger(decimals) ||
        decimals < 0 ||
        !cleanAmount ||
        !/^\d*(?:\.\d*)?$/.test(cleanAmount)
    ) {
        return false;
    }

    const [intPart = '', fracPart = ''] = cleanAmount.split('.');
    // Must contain at least one non-zero digit to represent a strictly positive amount.
    if (!/[1-9]/.test(intPart) && !/[1-9]/.test(fracPart)) {
        return false;
    }
    if (rawBalance <= 0n) {
        return true;
    }

    const scale = Math.max(decimals, fracPart.length);
    const scaledAmount = BigInt(`${intPart || '0'}${fracPart.padEnd(scale, '0')}`);
    const scaledBalance = rawBalance * 10n ** BigInt(scale - decimals);
    return scaledAmount > scaledBalance;
};

export interface BalanceSortableToken {
    rawBalance?: bigint;
    pricePerTokenUSD?: number;
    decimals: number;
}

const safeUsdValue = (token: BalanceSortableToken): number => {
    if (
        token.rawBalance === undefined ||
        token.pricePerTokenUSD === undefined ||
        !Number.isFinite(token.pricePerTokenUSD) ||
        token.pricePerTokenUSD < 0 ||
        !Number.isInteger(token.decimals) ||
        token.decimals < 0
    ) {
        return 0;
    }
    const usd = parseFloat(formatUnits(token.rawBalance, token.decimals)) * token.pricePerTokenUSD;
    return Number.isFinite(usd) ? usd : 0;
};

/**
 * Sorts tokens by USD value (descending), then by raw balance (descending).
 * Returns 0 for ties so the comparator stays consistent and order-independent.
 */
export const compareTokensByBalance = (a: BalanceSortableToken, b: BalanceSortableToken): number => {
    const valA = safeUsdValue(a);
    const valB = safeUsdValue(b);
    if (valB !== valA) return valB - valA;
    const rawA = a.rawBalance ?? 0n;
    const rawB = b.rawBalance ?? 0n;
    if (rawB === rawA) return 0;
    return rawB > rawA ? 1 : -1;
};
