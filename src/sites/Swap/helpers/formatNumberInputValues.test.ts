import { describe, expect, it } from 'vitest';
import {
    BalanceSortableToken,
    compareTokensByBalance,
    formatNumberWithCommas,
    isInsufficientBalance,
    sanitizeNumberInput,
} from './formatNumberInputValues';

describe('sanitizeNumberInput', () => {
    it('accepts plain integer, decimal and partially typed values', () => {
        expect(sanitizeNumberInput('0')).toBe('0');
        expect(sanitizeNumberInput('123')).toBe('123');
        expect(sanitizeNumberInput('0.')).toBe('0.');
        expect(sanitizeNumberInput('0.5')).toBe('0.5');
        expect(sanitizeNumberInput('.5')).toBe('.5');
        expect(sanitizeNumberInput('')).toBe('');
        expect(sanitizeNumberInput('.')).toBe('.');
    });

    it('strips thousands separators before validating', () => {
        expect(sanitizeNumberInput('1,234')).toBe('1234');
        expect(sanitizeNumberInput('1,234,567.89')).toBe('1234567.89');
    });

    it('rejects non-numeric, negative and scientific-notation input', () => {
        expect(sanitizeNumberInput('abc')).toBeNull();
        expect(sanitizeNumberInput('12a')).toBeNull();
        expect(sanitizeNumberInput('-1')).toBeNull();
        expect(sanitizeNumberInput('1e5')).toBeNull();
        expect(sanitizeNumberInput('1..2')).toBeNull();
        expect(sanitizeNumberInput('1.2.3')).toBeNull();
        expect(sanitizeNumberInput(' 1')).toBeNull();
        expect(sanitizeNumberInput(null)).toBeNull();
        expect(sanitizeNumberInput(undefined)).toBeNull();
    });
});

describe('isInsufficientBalance', () => {
    it('returns false when no positive amount has been typed yet', () => {
        expect(isInsufficientBalance('', 0n, 18)).toBe(false);
        expect(isInsufficientBalance(undefined, 0n, 18)).toBe(false);
        expect(isInsufficientBalance('0', 0n, 18)).toBe(false);
        expect(isInsufficientBalance('0.0', 1_000n, 18)).toBe(false);
        expect(isInsufficientBalance('.', 1_000n, 18)).toBe(false);
    });

    it('returns false while the balance or decimals have not loaded', () => {
        expect(isInsufficientBalance('1', undefined, 18)).toBe(false);
        expect(isInsufficientBalance('1', 1_000n, undefined)).toBe(false);
    });

    it('reports insufficient balance when the wallet holds exactly zero', () => {
        expect(isInsufficientBalance('0.000001', 0n, 18)).toBe(true);
        expect(isInsufficientBalance('1', 0n, 6)).toBe(true);
    });

    it('compares the typed amount against the raw balance in base units', () => {
        expect(isInsufficientBalance('1', 1_000_000n, 6)).toBe(false);
        expect(isInsufficientBalance('1.000001', 1_000_000n, 6)).toBe(true);
        expect(isInsufficientBalance('1.5', 1_500_000n, 6)).toBe(false);
        expect(isInsufficientBalance('1001', 1_000n, 0)).toBe(true);
        expect(isInsufficientBalance('1000', 1_000n, 0)).toBe(false);
    });

    it('handles amounts formatted with thousands separators', () => {
        expect(isInsufficientBalance('1,234', 1_000n * 10n ** 18n, 18)).toBe(true);
        expect(isInsufficientBalance('1,234', 1_000n * 10n ** 18n, 6)).toBe(false);
        expect(isInsufficientBalance('1,234.5', 1_234_500_000n, 6)).toBe(false);
    });

    it('returns false for non-numeric or partially typed amounts', () => {
        expect(isInsufficientBalance('not-a-number', 1_000n, 18)).toBe(false);
    });

    it('compares exact decimal precision without parseUnits rounding down', () => {
        expect(isInsufficientBalance('0.0000001', 0n, 6)).toBe(true);
        expect(isInsufficientBalance('1.0000001', 1_000_000n, 6)).toBe(true);
        expect(isInsufficientBalance('0.9999994', 999_999n, 6)).toBe(true);
        expect(isInsufficientBalance('0.9999994', 1_000_000n, 6)).toBe(false);
        expect(isInsufficientBalance('0.0000001', 1n, 6)).toBe(false);
        expect(isInsufficientBalance(`0.${'0'.repeat(350)}1`, 0n, 18)).toBe(true);
        expect(isInsufficientBalance('1', 1_000n, -1)).toBe(false);
    });
});

describe('formatNumberWithCommas', () => {
    it('returns empty string for non-finite numeric values', () => {
        expect(formatNumberWithCommas(Number.NaN)).toBe('');
        expect(formatNumberWithCommas(Number.POSITIVE_INFINITY)).toBe('');
        expect(formatNumberWithCommas(Number.NEGATIVE_INFINITY)).toBe('');
    });

    it('formats valid integers and decimals with commas', () => {
        expect(formatNumberWithCommas('1234567.89')).toBe('1,234,567.89');
        expect(formatNumberWithCommas('.')).toBe('.');
    });
});

describe('compareTokensByBalance', () => {
    const token = (overrides: Partial<BalanceSortableToken>): BalanceSortableToken => ({
        rawBalance: 0n,
        pricePerTokenUSD: 1,
        decimals: 0,
        ...overrides,
    });

    it('orders tokens by USD value descending', () => {
        const low = token({ rawBalance: 1n, pricePerTokenUSD: 1 });
        const high = token({ rawBalance: 10n, pricePerTokenUSD: 1 });
        expect(compareTokensByBalance(low, high)).toBeGreaterThan(0);
        expect(compareTokensByBalance(high, low)).toBeLessThan(0);
        expect([low, high].sort(compareTokensByBalance)).toEqual([high, low]);
    });

    it('falls back to raw balance when USD values are equal', () => {
        const small = token({ rawBalance: 5n, pricePerTokenUSD: 2 });
        const large = token({ rawBalance: 10n, pricePerTokenUSD: 1 });
        expect(compareTokensByBalance(small, large)).toBeGreaterThan(0);
        expect(compareTokensByBalance(large, small)).toBeLessThan(0);
    });

    it('returns 0 for equal balances so the comparator contract holds', () => {
        const a = token({ rawBalance: 42n, pricePerTokenUSD: 1 });
        const b = token({ rawBalance: 42n, pricePerTokenUSD: 1 });
        expect(compareTokensByBalance(a, b)).toBe(0);
        expect(compareTokensByBalance(b, a)).toBe(0);
    });

    it('treats missing balances or prices as zero value', () => {
        const unpriced = token({ rawBalance: 100n, pricePerTokenUSD: undefined });
        const unloaded = token({ rawBalance: undefined, pricePerTokenUSD: 10 });
        const priced = token({ rawBalance: 1n, pricePerTokenUSD: 1 });
        expect(compareTokensByBalance(unpriced, unloaded)).toBeLessThan(0);
        expect(compareTokensByBalance(unloaded, unpriced)).toBeGreaterThan(0);
        expect(compareTokensByBalance(priced, unpriced)).toBeLessThan(0);
        expect(compareTokensByBalance(unloaded, priced)).toBeGreaterThan(0);
    });

    it('uses token decimals when computing USD value', () => {
        const sixDecimals = token({ rawBalance: 1_000_000n, pricePerTokenUSD: 1, decimals: 6 });
        const eighteenDecimals = token({ rawBalance: 1_000_000n, pricePerTokenUSD: 1, decimals: 18 });
        expect(compareTokensByBalance(sixDecimals, eighteenDecimals)).toBeLessThan(0);
        expect([eighteenDecimals, sixDecimals].sort(compareTokensByBalance)).toEqual([sixDecimals, eighteenDecimals]);
    });

    it('handles non-finite prices and invalid decimals without producing NaN comparator results', () => {
        const nanPrice = token({ rawBalance: 50n, pricePerTokenUSD: Number.NaN, decimals: 6 });
        const infPrice = token({ rawBalance: 100n, pricePerTokenUSD: Number.POSITIVE_INFINITY, decimals: 6 });
        const badDecimals = token({ rawBalance: 10n, pricePerTokenUSD: 5, decimals: -2 });
        const valid = token({ rawBalance: 1_000_000n, pricePerTokenUSD: 2, decimals: 6 });
        expect(Number.isNaN(compareTokensByBalance(nanPrice, valid))).toBe(false);
        expect(Number.isNaN(compareTokensByBalance(infPrice, valid))).toBe(false);
        expect(Number.isNaN(compareTokensByBalance(badDecimals, valid))).toBe(false);
        expect([nanPrice, badDecimals, valid, infPrice].sort(compareTokensByBalance)).toEqual([
            valid,
            infPrice,
            nanPrice,
            badDecimals,
        ]);
    });
});
