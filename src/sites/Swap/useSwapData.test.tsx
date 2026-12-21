import { act, renderHook } from '@testing-library/react';
import { ChainId, CurrencyAmount, Ether, Price, Token } from '@uniswap/sdk-core';
import type { TransactionReceipt, TransactionResponse } from 'ethers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnabledTokensEnum, TOKEN_DEFINITIONS } from '@/ui-shared/hooks/swap/lib/constants';
import { TransactionState } from '@/ui-shared/hooks/swap/lib/providers';
import type { SwapDirection, V3TradeDetails } from '@/ui-shared/hooks/swap/lib/types';
import { MessageType, postToParentIframe, useIframeMessage } from '@/ui-shared/hooks/swap/useIframeMessage';
import { useSwapData } from './useSwapData';

const mockUseConnection = vi.fn();
const mockUseBalance = vi.fn();
const mockUseEstimateFeesPerGas = vi.fn();
const mockUseReadContracts = vi.fn();
const mockUseUniswapV3Interactions = vi.fn();
const mockUseTokenDisplayInfo = vi.fn();
const mockFetchTokenPriceUSD = vi.fn();

vi.mock('wagmi', () => ({
    useConnection: () => mockUseConnection(),
    useBalance: () => mockUseBalance(),
    useEstimateFeesPerGas: () => mockUseEstimateFeesPerGas(),
    useReadContracts: () => mockUseReadContracts(),
}));

vi.mock('@/ui-shared/hooks/swap/useSwapV3', () => ({
    useUniswapV3Interactions: () => mockUseUniswapV3Interactions(),
}));

vi.mock('./helpers/useTokenInfo', () => ({
    useTokenDisplayInfo: (args: { uiTokenDefinition?: { symbol?: string } }) => mockUseTokenDisplayInfo(args),
}));

vi.mock('@/ui-shared/hooks/swap/lib/utils', async () => {
    const actual = await vi.importActual<typeof import('@/ui-shared/hooks/swap/lib/utils')>(
        '@/ui-shared/hooks/swap/lib/utils',
    );
    return {
        ...actual,
        fetchTokenPriceUSD: (symbol: string) => mockFetchTokenPriceUSD(symbol),
    };
});

const MAINNET_ETH = Ether.onChain(ChainId.MAINNET);
const MAINNET_XTM = new Token(ChainId.MAINNET, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Tari');

function buildTradeDetails(ethWei = '1000000000000000000', xtmWei = '30000000000000000000000'): V3TradeDetails {
    const inputAmount = CurrencyAmount.fromRawAmount(MAINNET_ETH, ethWei);
    const outputAmount = CurrencyAmount.fromRawAmount(MAINNET_XTM, xtmWei);
    return {
        inputToken: MAINNET_ETH,
        outputToken: MAINNET_XTM,
        inputAmount,
        outputAmount,
        minimumReceived: outputAmount,
        executionPrice: new Price(MAINNET_ETH, MAINNET_XTM, ethWei, xtmWei),
        priceImpactPercent: '0.42',
        estimatedGasFeeNative: '150000',
        path: [],
        transactionRequest: {
            to: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
            data: '0x1234',
            value: 1_000_000_000_000_000_000n,
        },
    };
}

describe('useIframeMessage & postToParentIframe', () => {
    const originalParent = window.parent;

    afterEach(() => {
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: originalParent,
        });
    });

    it('posts typed iframe messages to window.parent and cleans up message listeners on unmount', () => {
        const postMessageSpy = vi.fn();
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: { postMessage: postMessageSpy },
        });

        postToParentIframe({ type: MessageType.APPROVE_REQUEST }, 'https://tari.com');
        expect(postMessageSpy).toHaveBeenCalledWith({ type: MessageType.APPROVE_REQUEST }, 'https://tari.com');

        const onMessage = vi.fn();
        const { unmount } = renderHook(() => useIframeMessage(onMessage));

        act(() => {
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'EXECUTE_SWAP' } }));
        });
        expect(onMessage).toHaveBeenCalledTimes(1);

        unmount();

        act(() => {
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'EXECUTE_SWAP' } }));
        });
        expect(onMessage).toHaveBeenCalledTimes(1);
    });
});

describe('useSwapData hook', () => {
    let currentDirection: SwapDirection;
    const mockSetDirection = vi.fn();
    const mockSetPairTokenAddress = vi.fn();
    const mockGetTradeDetails = vi.fn();
    const mockExecuteSwap = vi.fn();
    const mockRefetchFrom = vi.fn().mockResolvedValue(undefined);
    const mockRefetchTo = vi.fn().mockResolvedValue(undefined);

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        currentDirection = 'toXtm';

        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            chain: { id: ChainId.MAINNET },
        });
        mockUseBalance.mockReturnValue({
            data: { value: 2_000_000_000_000_000_000n },
        });
        mockUseEstimateFeesPerGas.mockReturnValue({
            data: { gasPrice: 20_000_000_000n },
        });
        mockUseReadContracts.mockReturnValue({
            data: [{ status: 'success', result: 500_000_000n }],
        });
        mockFetchTokenPriceUSD.mockImplementation(async (symbol: string) => {
            if (symbol === 'ETH') return 3000;
            if (symbol === 'USDC' || symbol === 'USDT') return 1;
            return 0.1;
        });

        mockUseTokenDisplayInfo.mockImplementation(
            ({ uiTokenDefinition }: { uiTokenDefinition?: { symbol?: string } }) => {
                if (uiTokenDefinition?.symbol === 'wXTM') {
                    return {
                        tokenDisplayInfo: {
                            label: 'Tari',
                            symbol: EnabledTokensEnum.WXTM,
                            address: MAINNET_XTM.address,
                            iconSymbol: 'wxtm',
                            definition: MAINNET_XTM,
                            balance: '1,000 wXTM',
                            rawBalance: 1_000_000_000_000_000_000_000n,
                            decimals: 18,
                        },
                        refetch: mockRefetchTo,
                    };
                }
                return {
                    tokenDisplayInfo: {
                        label: 'Ethereum',
                        symbol: EnabledTokensEnum.ETH,
                        address: null,
                        iconSymbol: 'eth',
                        definition: MAINNET_ETH,
                        balance: '2.00 ETH',
                        rawBalance: 2_000_000_000_000_000_000n,
                        decimals: 18,
                    },
                    refetch: mockRefetchFrom,
                };
            },
        );

        mockSetDirection.mockImplementation((next: SwapDirection) => {
            currentDirection = next;
        });
        mockGetTradeDetails.mockResolvedValue(buildTradeDetails());

        mockUseUniswapV3Interactions.mockImplementation(() => ({
            direction: currentDirection,
            addLiquidityV3: vi.fn(),
            token0: currentDirection === 'toXtm' ? MAINNET_ETH : MAINNET_XTM,
            token1: currentDirection === 'toXtm' ? MAINNET_XTM : MAINNET_ETH,
            setDirection: mockSetDirection,
            setPairTokenAddress: mockSetPairTokenAddress,
            getTradeDetails: mockGetTradeDetails,
            addXtmToWallet: vi.fn(),
            executeSwap: mockExecuteSwap,
            insufficientLiquidity: false,
            error: null,
        }));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sanitizes input, debounces quote requests, populates execution details, and detects insufficient balance', async () => {
        const { result } = renderHook(() => useSwapData());

        await act(async () => {
            await Promise.resolve();
        });

        act(() => {
            result.current.setFromAmount('abc');
        });
        expect(result.current.ethTokenAmount).toBe('');
        expect(mockGetTradeDetails).not.toHaveBeenCalled();

        act(() => {
            result.current.setFromAmount('0.');
        });
        expect(result.current.ethTokenAmount).toBe('0.');

        act(() => {
            result.current.setFromAmount('1');
        });
        expect(result.current.isLoading).toBe(true);

        await act(async () => {
            vi.advanceTimersByTime(500);
            await Promise.resolve();
        });

        expect(mockGetTradeDetails).toHaveBeenCalledTimes(1);
        expect(mockGetTradeDetails.mock.calls[0][0]).toBe('1000000000000000000');
        expect(result.current.isLoading).toBe(false);
        expect(result.current.wxtmAmount).toBe('30,000.0000');
        expect(result.current.transaction.priceImpact).toBe('0.42%');
        expect(result.current.transaction.networkFee).toBe('0.003');
        expect(result.current.transaction.executionPrice).toContain('1 ETH = 30,000 wXTM');
        expect(result.current.notEnoughBalance).toBe(false);

        act(() => {
            result.current.setFromAmount('5');
        });
        expect(result.current.notEnoughBalance).toBe(true);

        act(() => {
            result.current.setFromAmount('0');
        });
        expect(result.current.wxtmAmount).toBe('');
        expect(result.current.isLoading).toBe(false);
    });

    it('clears stale quote output on quote failure, ignores aborted requests, and surfaces engine errors', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
        mockGetTradeDetails.mockRejectedValueOnce(abortErr);

        const { result, rerender } = renderHook(() => useSwapData());

        act(() => {
            result.current.setFromAmount('1');
        });
        await act(async () => {
            vi.advanceTimersByTime(500);
            await Promise.resolve();
        });
        expect(consoleErrorSpy).not.toHaveBeenCalled();
        expect(result.current.error).toBeNull();

        mockGetTradeDetails.mockResolvedValueOnce(buildTradeDetails());
        act(() => {
            result.current.setFromAmount('1.1');
        });
        await act(async () => {
            vi.advanceTimersByTime(500);
            await Promise.resolve();
        });
        expect(result.current.wxtmAmount).toBe('30,000.0000');

        mockGetTradeDetails.mockRejectedValueOnce(new Error('RPC timeout'));
        act(() => {
            result.current.setFromAmount('1.2');
        });
        await act(async () => {
            vi.advanceTimersByTime(500);
            await Promise.resolve();
        });

        expect(consoleErrorSpy).toHaveBeenCalled();
        expect(result.current.isLoading).toBe(false);
        expect(result.current.wxtmAmount).toBe('');
        expect(result.current.transaction.executionPrice).toBeNull();

        mockUseUniswapV3Interactions.mockImplementation(() => ({
            direction: currentDirection,
            addLiquidityV3: vi.fn(),
            token0: MAINNET_ETH,
            token1: MAINNET_XTM,
            setDirection: mockSetDirection,
            setPairTokenAddress: mockSetPairTokenAddress,
            getTradeDetails: mockGetTradeDetails,
            addXtmToWallet: vi.fn(),
            executeSwap: mockExecuteSwap,
            insufficientLiquidity: true,
            error: 'Insufficient liquidity for this trade.',
        }));
        rerender();
        expect(result.current.error).toBe('Insufficient liquidity for this trade.');
        expect(result.current.insufficientLiquidity).toBe(true);

        consoleErrorSpy.mockRestore();
    });

    it('validates trade details before execution, handles reverts, and clears state + refreshes balances on success', async () => {
        const { result } = renderHook(() => useSwapData());

        await act(async () => {
            await result.current.handleConfirm();
        });
        expect(result.current.error).toBe('Trade details are missing. Please try again.');

        act(() => {
            result.current.setFromAmount('1');
        });
        await act(async () => {
            vi.advanceTimersByTime(500);
            await Promise.resolve();
        });

        mockExecuteSwap.mockResolvedValueOnce({
            response: { hash: '0xreverted' } as unknown as TransactionResponse,
            receipt: { status: 0, blockHash: '0xbadblock' } as unknown as TransactionReceipt,
        });

        await act(async () => {
            await result.current.handleConfirm();
        });
        expect(result.current.error).toBe('Transaction 0xreverted failed on-chain.');

        mockExecuteSwap.mockResolvedValueOnce({
            response: { hash: '0xgoodtx' } as unknown as TransactionResponse,
            receipt: { status: 1, blockHash: '0xgoodblock' } as unknown as TransactionReceipt,
            actualFeeWei: 2_000_000_000_000_000n,
            status: TransactionState.Sent,
        });

        await act(async () => {
            await result.current.handleConfirm();
        });

        expect(result.current.error).toBeNull();
        expect(result.current.ethTokenAmount).toBe('');
        expect(result.current.wxtmAmount).toBe('');
        expect(result.current.transaction.transactionId).toBe('0xgoodtx');
        expect(result.current.transaction.txBlockHash).toBe('0xgoodblock');
        expect(result.current.transaction.paidTransactionFeeSwap).toBe('0.002');

        await act(async () => {
            vi.advanceTimersByTime(3000);
            await Promise.resolve();
        });
        expect(mockRefetchFrom).toHaveBeenCalledTimes(1);
        expect(mockRefetchTo).toHaveBeenCalledTimes(1);
    });

    it('switches pair token and toggles direction while resetting state and scheduling a fresh quote', () => {
        const usdcDef = TOKEN_DEFINITIONS.USDC?.[ChainId.MAINNET];
        expect(usdcDef).toBeDefined();

        const { result } = renderHook(() => useSwapData());

        act(() => {
            result.current.handleSelectFromToken({
                label: 'USD Coin',
                symbol: EnabledTokensEnum.USDC,
                address: usdcDef!.address as `0x${string}`,
                iconSymbol: 'usdc',
                definition: usdcDef!,
                decimals: 6,
            });
        });

        expect(mockSetPairTokenAddress).toHaveBeenCalledWith(usdcDef!.address);
        expect(result.current.ethTokenAmount).toBe('1');
        expect(result.current.tokenSelectOpen).toBe(false);

        act(() => {
            result.current.handleToggleUiDirection();
        });
        expect(mockSetDirection).toHaveBeenCalledWith('fromXtm');
    });
});
