import { describe, expect, it, vi, afterEach } from 'vitest';
import { CurrencyAmount, Token } from '@uniswap/sdk-core';
import { FeeAmount } from '@uniswap/v3-sdk';
import {
    encodePath,
    fetchTokenPriceUSD,
    formatAmountSmartly,
    formatDisplayBalanceForSelectable,
    formatNativeGasFee,
    formatThresholdDecimal,
} from './utils';

const WXTM = new Token(1, '0x1111111111111111111111111111111111111111', 18, 'wXTM', 'wXTM');
const USDC = new Token(1, '0x2222222222222222222222222222222222222222', 6, 'USDC', 'USDC');

const amountOf = (token: Token, raw: bigint) => CurrencyAmount.fromRawAmount(token, raw.toString());

describe('encodePath', () => {
    it('packs token addresses and fee tiers into a single hex path', () => {
        const path = encodePath([WXTM.address as `0x${string}`, USDC.address as `0x${string}`], [FeeAmount.MEDIUM]);
        expect(path).toBe('0x1111111111111111111111111111111111111111000bb82222222222222222222222222222222222222222');
    });

    it('pads fee tiers to 6 hex characters', () => {
        const path = encodePath([WXTM.address as `0x${string}`, USDC.address as `0x${string}`], [FeeAmount.LOWEST]);
        expect(path.slice(42, 48)).toBe('000064');
    });

    it('chains multiple hops in order', () => {
        const tokens: `0x${string}`[] = [
            '0x1111111111111111111111111111111111111111',
            '0x2222222222222222222222222222222222222222',
            '0x3333333333333333333333333333333333333333',
        ];
        const path = encodePath(tokens, [FeeAmount.LOW, FeeAmount.HIGH]);
        expect(path).toBe(
            '0x11111111111111111111111111111111111111110001f422222222222222222222222222222222222222220027103333333333333333333333333333333333333333',
        );
    });

    it('throws when the token count does not match the fee count', () => {
        const tokens: `0x${string}`[] = ['0x1111111111111111111111111111111111111111'];
        expect(() => encodePath(tokens, [FeeAmount.MEDIUM])).toThrow(/tokens length must be fees length \+ 1/);
        expect(encodePath(tokens, [])).toBe(tokens[0]);
        expect(() => encodePath([...tokens, tokens[0]], [])).toThrow();
    });
});

describe('formatNativeGasFee', () => {
    it('returns null when the fee has not been estimated yet', () => {
        expect(formatNativeGasFee(undefined)).toBeNull();
    });

    it('formats wei using 18 decimals and the default ETH symbol', () => {
        expect(formatNativeGasFee(0n)).toBe('0.00 ETH');
        expect(formatNativeGasFee(1_500_000_000_000_000n)).toBe('0.0015 ETH');
        expect(formatNativeGasFee(1_000_000_000_000_000_000n)).toBe('1.00 ETH');
    });

    it('honours custom decimals, symbol and minimum fraction digits', () => {
        expect(formatNativeGasFee(1_500_000_000n, 6, 'USDC')).toBe('1,500.00 USDC');
        expect(formatNativeGasFee(1_230_000_000_000_000n, 18, 'XTM', 4)).toBe('0.00123 XTM');
        expect(formatNativeGasFee(1_000_000_000_000_000_000n, 18, 'XTM', 4)).toBe('1.0000 XTM');
    });
});

describe('formatDisplayBalanceForSelectable', () => {
    it('renders a zero balance when the raw balance has not loaded', () => {
        expect(formatDisplayBalanceForSelectable(undefined, 18, 'ETH', { locale: 'en-US' })).toBe('0.00 ETH');
    });

    it('renders a real zero balance the same way', () => {
        expect(formatDisplayBalanceForSelectable(0n, 18, 'ETH', { locale: 'en-US' })).toBe('0.00 ETH');
    });

    it('groups thousands and caps fraction digits by the token decimals', () => {
        expect(formatDisplayBalanceForSelectable(1234_560_000_000_000_000_000n, 18, 'ETH', { locale: 'en-US' })).toBe(
            '1,234.56 ETH',
        );
        expect(formatDisplayBalanceForSelectable(1234_567_800n, 6, 'USDC', { locale: 'en-US' })).toBe(
            '1,234.5678 USDC',
        );
        expect(formatDisplayBalanceForSelectable(5n, 0, 'WEI', { locale: 'en-US' })).toBe('5 WEI');
    });

    it('shows a threshold marker for dust below the display minimum', () => {
        expect(formatDisplayBalanceForSelectable(100n, 18, 'ETH', { locale: 'en-US' })).toBe('< 0.000001 ETH');
    });
});

describe('formatAmountSmartly', () => {
    it('returns an empty string when there is no amount', () => {
        expect(formatAmountSmartly(undefined)).toBe('');
    });

    it('formats zero with the fixed decimal count', () => {
        expect(formatAmountSmartly(amountOf(WXTM, 0n))).toBe('0.0000');
    });

    it('shows a threshold marker for amounts below the display minimum', () => {
        expect(formatAmountSmartly(amountOf(WXTM, 100n))).toBe('< 0.000001');
        expect(formatAmountSmartly(amountOf(WXTM, 999_999_999_999n))).toBe('< 0.000001');
    });

    it('formats regular amounts with significant digits', () => {
        expect(formatAmountSmartly(amountOf(WXTM, 1_234_567_890_000_000_000n))).toBe('1.23456');
    });

    it('formats large amounts with fixed decimals and thousands separators', () => {
        expect(formatAmountSmartly(amountOf(WXTM, 1_234_500_000_000_000_000_000n))).toBe('1,234.5000');
        expect(formatAmountSmartly(amountOf(USDC, 100_000_000n))).toBe('100.0000');
    });

    it('respects custom thresholds and significant digits', () => {
        expect(
            formatAmountSmartly(amountOf(WXTM, 1_234_567_890_000_000_000n), {
                significantDigitsForSmall: 3,
                bigNumberThreshold: 10,
            }),
        ).toBe('1.23');
        expect(formatAmountSmartly(amountOf(WXTM, 5_000_000n), { displayThresholdMinVal: 0.01 })).toBe('< 0.01');
    });
});

describe('fetchTokenPriceUSD', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('skips the network call for unsupported symbols', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        await expect(fetchTokenPriceUSD('USDC')).resolves.toBeUndefined();
        await expect(fetchTokenPriceUSD('')).resolves.toBeUndefined();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns the ETH-USD price from the price endpoint', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ json: async () => ({ 'ETH-USD': 3123.45 }) });
        vi.stubGlobal('fetch', fetchMock);
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBe(3123.45);
        expect(fetchMock).toHaveBeenCalledWith('https://rwa.y.at/miner/exchange-prices/hourly?instruments=ETH-USD');
    });

    it('returns undefined when the response is missing or malformed', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({}) }));
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBeUndefined();

        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ 'ETH-USD': '3123.45' }) }));
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBeUndefined();

        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBeUndefined();
    });

    it('returns undefined on non-OK HTTP status or non-finite / non-positive prices', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('upstream error', { status: 502 })));
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBeUndefined();

        for (const invalidPrice of [0, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
            vi.stubGlobal(
                'fetch',
                vi
                    .fn()
                    .mockResolvedValueOnce(new Response(JSON.stringify({ 'ETH-USD': invalidPrice }), { status: 200 })),
            );
            await expect(fetchTokenPriceUSD('ETH')).resolves.toBeUndefined();
        }

        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ 'ETH-USD': 3450.25 }), { status: 200 })),
        );
        await expect(fetchTokenPriceUSD('ETH')).resolves.toBe(3450.25);
        expect(errorSpy).toHaveBeenCalled();
        errorSpy.mockRestore();
    });
});

describe('formatThresholdDecimal and sub-threshold bounds', () => {
    it('formats scientific-notation and arbitrary decimal thresholds without exponent syntax or truncation', () => {
        expect(formatThresholdDecimal(0.000001)).toBe('0.000001');
        expect(formatThresholdDecimal(1e-7)).toBe('0.0000001');
        expect(formatThresholdDecimal(1.5e-7)).toBe('0.00000015');
        expect(formatThresholdDecimal(0.005)).toBe('0.005');
    });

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

        expect(formatAmountSmartly(amountOf(WXTM, 1n), { displayThresholdMinVal: 1.5e-7 })).toBe('< 0.00000015');
        expect(formatAmountSmartly(amountOf(WXTM, 1_000_000_000_000_000n), { displayThresholdMinVal: 0.005 })).toBe(
            '< 0.005',
        );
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
