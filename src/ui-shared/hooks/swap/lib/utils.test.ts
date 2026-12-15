import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurrencyAmount, Token } from '@uniswap/sdk-core';
import {
    fetchTokenPriceUSD,
    formatAmountSmartly,
    formatDisplayBalanceForSelectable,
    formatNativeGasFee,
    formatThresholdDecimal,
} from './utils';

describe('formatThresholdDecimal', () => {
    it('formats scientific-notation and arbitrary decimal thresholds without exponent syntax or truncation', () => {
        expect(formatThresholdDecimal(0.000001)).toBe('0.000001');
        expect(formatThresholdDecimal(1e-7)).toBe('0.0000001');
        expect(formatThresholdDecimal(1.5e-7)).toBe('0.00000015');
        expect(formatThresholdDecimal(0.005)).toBe('0.005');
    });
});

describe('formatDisplayBalanceForSelectable & formatAmountSmartly', () => {
    it('preserves exact threshold values for sub-threshold balances including < 1e-6', () => {
        expect(
            formatDisplayBalanceForSelectable(1n, 18, 'ETH', {
                displayThresholdMinVal: 1e-7,
            }),
        ).toBe('< 0.0000001 ETH');

        expect(
            formatDisplayBalanceForSelectable(1n, 18, 'ETH', {
                displayThresholdMinVal: 1.5e-7,
            }),
        ).toBe('< 0.00000015 ETH');

        expect(
            formatDisplayBalanceForSelectable(1_000_000_000_000_000n, 18, 'ETH', {
                displayThresholdMinVal: 0.005,
            }),
        ).toBe('< 0.005 ETH');

        const token = new Token(1, '0x0000000000000000000000000000000000000001', 18, 'WXTM', 'Wrapped XTM');
        const dust = CurrencyAmount.fromRawAmount(token, '1');
        expect(formatAmountSmartly(dust, { displayThresholdMinVal: 1.5e-7 })).toBe('< 0.00000015');
        expect(
            formatAmountSmartly(CurrencyAmount.fromRawAmount(token, '1000000000000000'), {
                displayThresholdMinVal: 0.005,
            }),
        ).toBe('< 0.005');
    });

    it('clamps fraction digits to Intl.NumberFormat [0, 20] bounds instead of throwing RangeError', () => {
        expect(() =>
            formatDisplayBalanceForSelectable(10n ** 24n, 24, 'NEAR', {
                minimumFractionDigits: 22,
                maximumFractionDigits: 24,
            }),
        ).not.toThrow();
        expect(() => formatNativeGasFee(10n ** 15n, 18, 'ETH', 25)).not.toThrow();
    });
});

describe('fetchTokenPriceUSD', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('returns undefined on non-OK HTTP status or non-finite / non-positive prices', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(' upstream error ', { status: 502 }));
        expect(await fetchTokenPriceUSD('ETH')).toBeUndefined();

        for (const invalidPrice of [0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
            vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
                new Response(JSON.stringify({ 'ETH-USD': invalidPrice }), { status: 200 }),
            );
            expect(await fetchTokenPriceUSD('ETH')).toBeUndefined();
        }

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ 'ETH-USD': 3450.25 }), { status: 200 }),
        );
        expect(await fetchTokenPriceUSD('ETH')).toBe(3450.25);
        expect(errorSpy).toHaveBeenCalled();
    });
});
