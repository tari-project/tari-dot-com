import { formatUnits, parseUnits } from 'viem';

export const formatNumberWithCommas = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined) {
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
 */
export const isInsufficientBalance = (
    amountStr: string | null | undefined,
    rawBalance: bigint | undefined,
    decimals: number | undefined,
): boolean => {
    const cleanAmount = cleanFormattedNumber(amountStr);
    const numericAmount = Number(cleanAmount);
    if (
        rawBalance === undefined ||
        decimals === undefined ||
        !cleanAmount ||
        Number.isNaN(numericAmount) ||
        numericAmount <= 0
    ) {
        return false;
    }
    try {
        return parseUnits(cleanAmount, decimals) > rawBalance;
    } catch {
        return true;
    }
};

export interface BalanceSortableToken {
    rawBalance?: bigint;
    pricePerTokenUSD?: number;
    decimals: number;
}

/**
 * Sorts tokens by USD value (descending), then by raw balance (descending).
 * Returns 0 for ties so the comparator stays consistent and order-independent.
 */
export const compareTokensByBalance = (a: BalanceSortableToken, b: BalanceSortableToken): number => {
    const valA =
        a.rawBalance !== undefined && a.pricePerTokenUSD !== undefined
            ? parseFloat(formatUnits(a.rawBalance, a.decimals)) * a.pricePerTokenUSD
            : 0;
    const valB =
        b.rawBalance !== undefined && b.pricePerTokenUSD !== undefined
            ? parseFloat(formatUnits(b.rawBalance, b.decimals)) * b.pricePerTokenUSD
            : 0;
    if (valB !== valA) return valB - valA;
    const rawA = a.rawBalance ?? 0n;
    const rawB = b.rawBalance ?? 0n;
    if (rawB === rawA) return 0;
    return rawB > rawA ? 1 : -1;
};
