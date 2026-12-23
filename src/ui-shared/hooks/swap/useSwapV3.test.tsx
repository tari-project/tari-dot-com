import { act, renderHook, waitFor } from '@testing-library/react';
import { ChainId, CurrencyAmount, Ether, Price, Token, WETH9 } from '@uniswap/sdk-core';
import type { Signer, TransactionReceipt, TransactionResponse } from 'ethers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransactionState } from './lib/providers';
import type { V3TradeDetails } from './lib/types';
import { useUniswapV3Interactions } from './useSwapV3';

const mockUseConnection = vi.fn();
const mockUsePublicClient = vi.fn();
const mockUseWalletClient = vi.fn();
const mockGetBestTradeForAmount = vi.fn();
const mockWalletClientToSigner = vi.fn();
const mockSendTransactionWithWagmiSigner = vi.fn();
const mockApprovePopulate = vi.fn();

vi.mock('wagmi', () => ({
    useConnection: () => mockUseConnection(),
    usePublicClient: () => mockUsePublicClient(),
    useWalletClient: () => mockUseWalletClient(),
}));

vi.mock('./useUniswapV3Pathfinder', () => ({
    useUniswapV3Pathfinder: () => ({
        getBestTradeForAmount: (...args: unknown[]) => mockGetBestTradeForAmount(...args),
    }),
}));

vi.mock('./lib/utils', async () => {
    const actual = await vi.importActual<typeof import('./lib/utils')>('./lib/utils');
    return {
        ...actual,
        walletClientToSigner: (...args: unknown[]) => mockWalletClientToSigner(...args),
    };
});

vi.mock('./lib/providers', async () => {
    const actual = await vi.importActual<typeof import('./lib/providers')>('./lib/providers');
    return {
        ...actual,
        sendTransactionWithWagmiSigner: (...args: unknown[]) => mockSendTransactionWithWagmiSigner(...args),
    };
});

vi.mock('ethers', async () => {
    const actual = await vi.importActual<typeof import('ethers')>('ethers');
    class MockContract {
        approve = {
            populateTransaction: (...args: unknown[]) => mockApprovePopulate(...args),
        };
    }
    return {
        ...actual,
        Contract: MockContract,
    };
});

const MAINNET_ETH = Ether.onChain(ChainId.MAINNET);
const MAINNET_XTM = new Token(ChainId.MAINNET, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Tari');
const MAINNET_USDC = new Token(ChainId.MAINNET, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 6, 'USDC', 'USD Coin');

describe('useUniswapV3Interactions', () => {
    const mockReadContract = vi.fn();
    const mockWalletRequest = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();

        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            isConnected: true,
            chain: { id: ChainId.MAINNET },
        });
        mockUsePublicClient.mockReturnValue({
            readContract: mockReadContract,
        });
        mockUseWalletClient.mockReturnValue({
            data: { request: mockWalletRequest },
        });
        mockWalletClientToSigner.mockResolvedValue({ getAddress: vi.fn() } as unknown as Signer);
        mockApprovePopulate.mockResolvedValue({
            to: MAINNET_USDC.address,
            data: '0xapprove',
        });
    });

    it('updates SDK input and output tokens across native ETH, WETH, ERC-20 pairs, and direction flips', async () => {
        const { result } = renderHook(() => useUniswapV3Interactions());

        await waitFor(() => {
            expect(result.current.isReady).toBe(true);
        });

        expect(result.current.token0?.isNative).toBe(true);
        expect(result.current.token1?.symbol).toBe('wXTM');

        act(() => {
            result.current.setPairTokenAddress(WETH9[ChainId.MAINNET].address);
        });
        expect(result.current.token0?.isNative).toBe(true);

        act(() => {
            result.current.setPairTokenAddress(MAINNET_USDC.address);
        });
        expect(result.current.token0?.symbol).toBe('USDC');
        expect(result.current.token1?.symbol).toBe('wXTM');

        act(() => {
            result.current.setDirection('fromXtm');
        });
        expect(result.current.token0?.symbol).toBe('wXTM');
        expect(result.current.token1?.symbol).toBe('USDC');
    });

    it('flags insufficientLiquidity when pathfinder reports an error or zero output amount', async () => {
        const { result } = renderHook(() => useUniswapV3Interactions());

        mockGetBestTradeForAmount.mockResolvedValueOnce({
            tradeDetails: null,
            error: 'No liquidity pool available',
        });

        await act(async () => {
            const trade = await result.current.getTradeDetails('1000000000000000000', 'ethTokenField');
            expect(trade.outputAmount?.quotient.toString()).toBe('0');
        });

        expect(result.current.error).toBe('No liquidity pool available');
        expect(result.current.insufficientLiquidity).toBe(true);
    });

    it('executes native ETH swaps directly without ERC-20 approval and invokes onApproveSuccess + onSuccess', async () => {
        const { result } = renderHook(() => useUniswapV3Interactions());
        await waitFor(() => {
            expect(result.current.isReady).toBe(true);
        });

        const inputAmount = CurrencyAmount.fromRawAmount(MAINNET_ETH, '1000000000000000000');
        const outputAmount = CurrencyAmount.fromRawAmount(MAINNET_XTM, '30000000000000000000000');
        const tradeDetails: V3TradeDetails = {
            inputToken: MAINNET_ETH,
            outputToken: MAINNET_XTM,
            inputAmount,
            outputAmount,
            minimumReceived: outputAmount,
            executionPrice: new Price(MAINNET_ETH, MAINNET_XTM, '1', '30000'),
            priceImpactPercent: '0.10',
            estimatedGasFeeNative: '120000',
            path: [],
            transactionRequest: {
                to: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
                data: '0xswapdata',
                value: 1_000_000_000_000_000_000n,
            },
        };

        mockSendTransactionWithWagmiSigner.mockResolvedValueOnce({
            state: TransactionState.Sent,
            response: { hash: '0xethswap' } as unknown as TransactionResponse,
            receipt: { blockHash: '0xethblock', status: 1 } as unknown as TransactionReceipt,
            actualFeeWei: 1_500_000_000_000_000n,
        });

        const onApproveRequest = vi.fn();
        const onApproveSuccess = vi.fn();
        const onSuccess = vi.fn();

        const swapOutcome = await act(async () =>
            result.current.executeSwap({
                tradeDetails,
                onApproveRequest,
                onApproveSuccess,
                onSuccess,
            }),
        );

        expect(mockReadContract).not.toHaveBeenCalled();
        expect(onApproveRequest).not.toHaveBeenCalled();
        expect(onApproveSuccess).toHaveBeenCalledTimes(1);
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(swapOutcome?.response.hash).toBe('0xethswap');
    });

    it('checks ERC-20 allowance and submits an approval transaction before executing the swap when allowance is insufficient', async () => {
        const { result } = renderHook(() => useUniswapV3Interactions());
        await waitFor(() => {
            expect(result.current.isReady).toBe(true);
        });

        const inputAmount = CurrencyAmount.fromRawAmount(MAINNET_USDC, '250000000');
        const outputAmount = CurrencyAmount.fromRawAmount(MAINNET_XTM, '2500000000000000000000');
        const tradeDetails: V3TradeDetails = {
            inputToken: MAINNET_USDC,
            outputToken: MAINNET_XTM,
            inputAmount,
            outputAmount,
            minimumReceived: outputAmount,
            executionPrice: new Price(MAINNET_USDC, MAINNET_XTM, '1', '10'),
            priceImpactPercent: '0.20',
            estimatedGasFeeNative: '180000',
            path: [],
            transactionRequest: {
                to: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
                data: '0xerc20swap',
                value: 0n,
            },
        };

        mockReadContract.mockResolvedValueOnce(0n);
        mockSendTransactionWithWagmiSigner
            .mockResolvedValueOnce({
                state: TransactionState.Sent,
                response: { hash: '0xapprovetx' } as unknown as TransactionResponse,
                receipt: { status: 1 } as unknown as TransactionReceipt,
            })
            .mockResolvedValueOnce({
                state: TransactionState.Sent,
                response: { hash: '0xusdcswap' } as unknown as TransactionResponse,
                receipt: { blockHash: '0xusdcblock', status: 1 } as unknown as TransactionReceipt,
            });

        const onApproveRequest = vi.fn();
        const onApproveSuccess = vi.fn();
        const onSuccess = vi.fn();

        await act(async () => {
            await result.current.executeSwap({
                tradeDetails,
                onApproveRequest,
                onApproveSuccess,
                onSuccess,
            });
        });

        expect(mockReadContract).toHaveBeenCalledTimes(1);
        expect(onApproveRequest).toHaveBeenCalledTimes(1);
        expect(onApproveSuccess).toHaveBeenCalledTimes(1);
        expect(mockSendTransactionWithWagmiSigner).toHaveBeenCalledTimes(2);
        expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it('requests wallet_watchAsset for wXTM via addXtmToWallet', async () => {
        mockWalletRequest.mockResolvedValueOnce(true);
        const { result } = renderHook(() => useUniswapV3Interactions());

        await act(async () => {
            const watched = await result.current.addXtmToWallet();
            expect(watched).toBe(true);
        });

        expect(mockWalletRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'wallet_watchAsset',
                params: expect.objectContaining({
                    type: 'ERC20',
                    options: expect.objectContaining({
                        symbol: 'wXTM',
                        decimals: 18,
                    }),
                }),
            }),
        );
    });
});
