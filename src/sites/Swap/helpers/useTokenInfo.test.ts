import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { Token } from '@uniswap/sdk-core';
import { useTokenDisplayInfo } from './useTokenInfo';

const mockUseBalance = vi.fn();
const mockUseReadContract = vi.fn();
const mockFetchTokenPriceUSD = vi.fn();

vi.mock('wagmi', () => ({
    useBalance: (...args: unknown[]) => mockUseBalance(...args),
    useReadContract: (...args: unknown[]) => mockUseReadContract(...args),
}));

vi.mock('@/ui-shared/hooks/swap/lib/utils', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/ui-shared/hooks/swap/lib/utils')>();
    return {
        ...actual,
        fetchTokenPriceUSD: (...args: unknown[]) => mockFetchTokenPriceUSD(...args),
    };
});

const ETH_LIKE_TOKEN = new Token(1, '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', 18, 'WETH', 'Wrapped Ether');
const WXTM_TOKEN = new Token(1, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Wrapped Tari');
const ZERO_DECIMAL_TOKEN = new Token(1, '0x0000000000000000000000000000000000000001', 0, 'UNIT', 'Whole Unit');

describe('useTokenDisplayInfo', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUseBalance.mockReturnValue({
            data: undefined,
            isLoading: false,
            refetch: vi.fn(),
        });
        mockUseReadContract.mockReturnValue({
            data: undefined,
            isLoading: false,
            refetch: vi.fn(),
        });
    });

    it('ignores stale out-of-order token price responses when switching tokens quickly', async () => {
        let resolveSlowEthPrice!: (price: number) => void;
        let resolveFastWxtmPrice!: (price: number) => void;

        mockFetchTokenPriceUSD.mockImplementation((symbol: string) => {
            if (symbol === 'WETH') {
                return new Promise<number>((resolve) => {
                    resolveSlowEthPrice = resolve;
                });
            }
            return new Promise<number>((resolve) => {
                resolveFastWxtmPrice = resolve;
            });
        });

        mockUseReadContract.mockReturnValue({
            data: 100n * 10n ** 18n,
            isLoading: false,
            refetch: vi.fn(),
        });

        const { result, rerender } = renderHook(
            ({ token }: { token: Token }) =>
                useTokenDisplayInfo({
                    uiTokenDefinition: token,
                    chainId: 1,
                    accountAddress: '0x000000000000000000000000000000000000dEaD',
                }),
            { initialProps: { token: ETH_LIKE_TOKEN } },
        );

        rerender({ token: WXTM_TOKEN });

        resolveFastWxtmPrice(0.05);
        await waitFor(() => {
            expect(result.current.tokenPrice).toBe(0.05);
        });

        // Resolve the older WETH ($3,000) request late; it must not overwrite wXTM's $0.05 price.
        resolveSlowEthPrice(3000);
        await new Promise((r) => setTimeout(r, 20));

        expect(result.current.tokenPrice).toBe(0.05);
        expect(result.current.tokenDisplayInfo?.usdValue).toBe('$5.00');
        expect(result.current.isLoading).toBe(false);
    });

    it('uses fallbackDefinition metadata, address, iconSymbol, and price when uiTokenDefinition is omitted', async () => {
        mockFetchTokenPriceUSD.mockResolvedValue(0.08);
        mockUseReadContract.mockReturnValue({
            data: 50n * 10n ** 18n,
            isLoading: false,
            refetch: vi.fn(),
        });

        const { result } = renderHook(() =>
            useTokenDisplayInfo({
                uiTokenDefinition: undefined,
                fallbackDefinition: WXTM_TOKEN,
                chainId: 1,
                accountAddress: '0x000000000000000000000000000000000000dEaD',
            }),
        );

        await waitFor(() => {
            expect(result.current.tokenPrice).toBe(0.08);
        });

        expect(mockFetchTokenPriceUSD).toHaveBeenCalledWith('wXTM');
        expect(result.current.tokenDisplayInfo?.address).toBe(WXTM_TOKEN.address);
        expect(result.current.tokenDisplayInfo?.iconSymbol).toBe('wxtm');
        expect(result.current.tokenDisplayInfo?.usdValue).toBe('$4.00');
    });

    it('preserves 0 decimals instead of coercing falsy 0 to 18 decimals', async () => {
        mockFetchTokenPriceUSD.mockResolvedValue(2);
        mockUseReadContract.mockReturnValue({
            data: 7n,
            isLoading: false,
            refetch: vi.fn(),
        });

        const { result } = renderHook(() =>
            useTokenDisplayInfo({
                uiTokenDefinition: ZERO_DECIMAL_TOKEN,
                chainId: 1,
                accountAddress: '0x000000000000000000000000000000000000dEaD',
            }),
        );

        await waitFor(() => {
            expect(result.current.tokenPrice).toBe(2);
        });

        expect(result.current.rawBalanceData?.decimals).toBe(0);
        expect(result.current.tokenDisplayInfo?.decimals).toBe(0);
        expect(result.current.tokenDisplayInfo?.usdValue).toBe('$14.00');
    });
});
