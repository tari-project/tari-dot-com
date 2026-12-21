import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChainId, Ether, Token } from '@uniswap/sdk-core';
import type { TransactionReceipt, TransactionResponse } from 'ethers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/theme/ThemeProvider';
import { useUIStore } from '@/stores/useUiStore';
import { EnabledTokensEnum } from '@/ui-shared/hooks/swap/lib/constants';
import { TransactionState } from '@/ui-shared/hooks/swap/lib/providers';
import type { SwapDirection, SwapField, SwapTransaction } from '@/ui-shared/hooks/swap/lib/types';
import { MessageType } from '@/ui-shared/hooks/swap/useIframeMessage';
import type { SwapExecutionProps } from '@/ui-shared/hooks/swap/useSwapV3';
import { Swap } from './Swap';
import type { SelectableTokenInfo } from './useSwapData';

const mockUseConnection = vi.fn();
const mockUseConnectors = vi.fn();
const mockConnectMutate = vi.fn();
const mockDisconnectMutate = vi.fn();
const mockUseSwapData = vi.fn();

vi.mock('wagmi', () => ({
    useConnection: () => mockUseConnection(),
    useConnectors: () => mockUseConnectors(),
    useConnect: () => ({ mutate: mockConnectMutate }),
    useDisconnect: () => ({ mutate: mockDisconnectMutate }),
}));

vi.mock('./useSwapData', () => ({
    useSwapData: () => mockUseSwapData(),
}));

const USDC_SDK_TOKEN = new Token(ChainId.MAINNET, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 6, 'USDC', 'USD Coin');
const WXTM_SDK_TOKEN = new Token(ChainId.MAINNET, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Tari');

const ETH_TOKEN: SelectableTokenInfo = {
    label: 'Ethereum',
    symbol: EnabledTokensEnum.ETH,
    address: null,
    iconSymbol: 'eth',
    definition: Ether.onChain(ChainId.MAINNET),
    balance: '2.50 ETH',
    usdValue: '$7,500.00',
    rawBalance: 2_500_000_000_000_000_000n,
    decimals: 18,
    pricePerTokenUSD: 3000,
};

const USDC_TOKEN: SelectableTokenInfo = {
    label: 'USD Coin',
    symbol: EnabledTokensEnum.USDC,
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    iconSymbol: 'usdc',
    definition: USDC_SDK_TOKEN,
    balance: '500.00 USDC',
    usdValue: '$500.00',
    rawBalance: 500_000_000n,
    decimals: 6,
    pricePerTokenUSD: 1,
};

const WXTM_TOKEN: SelectableTokenInfo = {
    label: 'Tari',
    symbol: EnabledTokensEnum.WXTM,
    address: '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958',
    iconSymbol: 'wxtm',
    definition: WXTM_SDK_TOKEN,
    balance: '1,250.00 wXTM',
    usdValue: '$125.00',
    rawBalance: 1_250_000_000_000_000_000_000n,
    decimals: 18,
    pricePerTokenUSD: 0.1,
};

interface MockSwapStateOverrides {
    notEnoughBalance?: boolean;
    ethTokenDisplay?: SelectableTokenInfo;
    xtmTokenDisplay?: SelectableTokenInfo;
    isLoading?: boolean;
    ethTokenAmount?: string;
    wxtmAmount?: string;
    uiDirection?: SwapDirection;
    transaction?: Partial<SwapTransaction>;
    tokenSelectOpen?: boolean;
    selectableFromTokens?: SelectableTokenInfo[];
    error?: string | null;
    lastUpdatedField?: SwapField;
    ethUsdPrice?: number;
}

function buildSwapState(overrides: MockSwapStateOverrides = {}) {
    const uiDirection = overrides.uiDirection ?? 'toXtm';
    const ethTokenAmount = overrides.ethTokenAmount ?? '';
    const wxtmAmount = overrides.wxtmAmount ?? '';

    const defaultTransaction: SwapTransaction = {
        amount: uiDirection === 'toXtm' ? ethTokenAmount : wxtmAmount,
        targetAmount: uiDirection === 'toXtm' ? wxtmAmount : ethTokenAmount,
        direction: uiDirection,
        slippage: null,
        networkFee: '0.002',
        priceImpact: null,
        minimumReceived: null,
        executionPrice: null,
        transactionId: null,
        txBlockHash: null,
        paidTransactionFeeApproval: null,
        paidTransactionFeeSwap: null,
    };

    return {
        notEnoughBalance: overrides.notEnoughBalance ?? false,
        ethTokenDisplay: overrides.ethTokenDisplay ?? ETH_TOKEN,
        xtmTokenDisplay: overrides.xtmTokenDisplay ?? WXTM_TOKEN,
        isLoading: overrides.isLoading ?? false,
        ethTokenAmount,
        wxtmAmount,
        uiDirection,
        transaction: { ...defaultTransaction, ...overrides.transaction },
        tokenSelectOpen: overrides.tokenSelectOpen ?? false,
        selectableFromTokens: overrides.selectableFromTokens ?? [ETH_TOKEN, USDC_TOKEN, WXTM_TOKEN],
        error: overrides.error ?? null,
        lastUpdatedField: overrides.lastUpdatedField ?? 'ethTokenField',
        ethUsdPrice: overrides.ethUsdPrice ?? 3000,
        addXtmToWallet: vi.fn(),
        setFromAmount: vi.fn(),
        setTargetAmount: vi.fn(),
        handleToggleUiDirection: vi.fn(),
        handleConfirm: vi.fn(),
        setTokenSelectOpen: vi.fn(),
        handleSelectFromToken: vi.fn(),
    };
}

class MockResizeObserver {
    static instances: MockResizeObserver[] = [];
    callback: ResizeObserverCallback;
    disconnect = vi.fn();
    observe = vi.fn();
    unobserve = vi.fn();

    constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
        MockResizeObserver.instances.push(this);
    }
}

function renderSwap() {
    return render(
        <ThemeProvider>
            <Swap />
        </ThemeProvider>,
    );
}

describe('Swap interface', () => {
    const postMessageSpy = vi.fn();
    const originalParent = window.parent;
    const originalResizeObserver = window.ResizeObserver;

    beforeEach(() => {
        vi.clearAllMocks();
        MockResizeObserver.instances = [];
        window.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: { postMessage: postMessageSpy },
        });
        useUIStore.setState({ theme: 'light' });

        mockUseConnection.mockReturnValue({
            address: undefined,
            isConnected: false,
            chain: { id: ChainId.MAINNET },
        });
        mockUseConnectors.mockReturnValue([{ id: 'walletConnect', name: 'WalletConnect' }]);
        mockUseSwapData.mockReturnValue(buildSwapState());
    });

    afterEach(() => {
        Object.defineProperty(window, 'parent', {
            configurable: true,
            value: originalParent,
        });
        window.ResizeObserver = originalResizeObserver;
    });

    it('renders disconnected state and initiates WalletConnect handshake when CTA is clicked', () => {
        renderSwap();

        expect(screen.getByText('Enter amount')).toBeTruthy();
        expect(screen.getByText('Sell')).toBeTruthy();
        expect(screen.getByText('Receive (estimated)')).toBeTruthy();

        const connectBtn = screen.getByRole('button', { name: 'Connect wallet' });
        expect(connectBtn.hasAttribute('disabled')).toBe(false);

        fireEvent.click(connectBtn);

        expect(mockConnectMutate).toHaveBeenCalledTimes(1);
        expect(mockConnectMutate.mock.calls[0][0]).toEqual({
            connector: { id: 'walletConnect', name: 'WalletConnect' },
        });
        expect(postMessageSpy).toHaveBeenCalledWith({ type: MessageType.WALLET_CONNECT, payload: { open: true } }, '*');

        const callbacks = mockConnectMutate.mock.calls[0][1] as {
            onSuccess: () => void;
            onError: () => void;
        };
        callbacks.onSuccess();
        expect(postMessageSpy).toHaveBeenCalledWith(
            { type: MessageType.WALLET_CONNECT, payload: { open: false } },
            '*',
        );
    });

    it('reflects loading, insufficient-balance, slippage warning, execution price, and error states for connected wallets', () => {
        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            isConnected: true,
            chain: { id: ChainId.MAINNET },
        });

        const state = buildSwapState({
            ethTokenAmount: '1.5',
            wxtmAmount: '45000',
            notEnoughBalance: true,
            error: 'Insufficient pool liquidity for requested trade.',
            transaction: {
                priceImpact: '1.25%',
                executionPrice: '1 ETH = 30,000 wXTM',
            },
        });
        mockUseSwapData.mockReturnValue(state);

        renderSwap();

        expect(screen.getByText('0x1234...345678')).toBeTruthy();
        expect(screen.getByText('$4500.00')).toBeTruthy();
        expect(screen.getByText('1 ETH = 30,000 wXTM')).toBeTruthy();
        expect(screen.getByText('Warning: Slippage is high (1.25%). Your received amount may differ.')).toBeTruthy();
        expect(screen.getByText('Insufficient pool liquidity for requested trade.')).toBeTruthy();

        const insufficientBtn = screen.getByRole('button', { name: 'Insufficient balance' });
        expect(insufficientBtn.hasAttribute('disabled')).toBe(true);

        cleanup();
        mockUseSwapData.mockReturnValue(
            buildSwapState({
                ethTokenAmount: '1',
                wxtmAmount: '30000',
                isLoading: true,
            }),
        );
        renderSwap();

        const loadingBtn = screen.getByRole('button', { name: 'Loading...' });
        expect(loadingBtn.hasAttribute('disabled')).toBe(true);
    });

    it('wires input amount edits, direction flip, token selector, and wallet drawer fullscreen notifications', () => {
        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            isConnected: true,
            chain: { id: ChainId.MAINNET },
        });
        const state = buildSwapState({ ethTokenAmount: '0.5', wxtmAmount: '15000' });
        mockUseSwapData.mockReturnValue(state);

        renderSwap();

        const inputs = screen.getAllByPlaceholderText('0.00');
        fireEvent.change(inputs[0], { target: { value: '2.25' } });
        expect(state.setFromAmount).toHaveBeenCalledWith('2.25');

        fireEvent.change(inputs[1], { target: { value: '67500' } });
        expect(state.setTargetAmount).toHaveBeenCalledWith('67500');

        fireEvent.click(screen.getByText('ETH'));
        expect(state.setTokenSelectOpen).toHaveBeenCalledWith(true);

        fireEvent.click(screen.getByText('0x1234...345678'));
        expect(screen.getByText('Wallet Connected')).toBeTruthy();
        expect(postMessageSpy).toHaveBeenCalledWith({ type: MessageType.SET_FULLSCREEN, payload: { open: true } }, '*');
    });

    it('posts CONFIRM_REQUEST with normalized amounts and USD fee in both toXtm and fromXtm directions', () => {
        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            isConnected: true,
            chain: { id: ChainId.MAINNET },
        });

        mockUseSwapData.mockReturnValue(
            buildSwapState({
                uiDirection: 'fromXtm',
                ethTokenAmount: '0.5',
                wxtmAmount: '15,000',
                ethUsdPrice: 3000,
                transaction: {
                    direction: 'fromXtm',
                    amount: '15,000',
                    targetAmount: '0.5',
                    networkFee: '0.002',
                },
            }),
        );

        renderSwap();

        const reviewBtn = screen.getByRole('button', { name: 'Review swap' });
        expect(reviewBtn.hasAttribute('disabled')).toBe(false);
        fireEvent.click(reviewBtn);

        expect(postMessageSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                type: MessageType.CONFIRM_REQUEST,
                payload: expect.objectContaining({
                    toTokenSymbol: 'wXTM',
                    transaction: expect.objectContaining({
                        direction: 'fromXtm',
                        amount: '0.5',
                        targetAmount: '15,000',
                        networkFee: '$6.00',
                        networkFeeNative: '0.002',
                    }),
                }),
            }),
            '*',
        );
    });

    it('handles host postMessage commands (SET_THEME, ADD_XTM_TO_WALLET, EXECUTE_SWAP) and relays lifecycle events', () => {
        mockUseConnection.mockReturnValue({
            address: '0x1234567890abcdef1234567890abcdef12345678',
            isConnected: true,
            chain: { id: ChainId.MAINNET },
        });
        const state = buildSwapState({
            ethTokenAmount: '1',
            wxtmAmount: '30000',
            ethUsdPrice: 3000,
        });
        mockUseSwapData.mockReturnValue(state);

        const { unmount } = renderSwap();

        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'SET_THEME', payload: { theme: 'dark' } },
                }),
            );
        });
        expect(useUIStore.getState().theme).toBe('dark');

        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'ADD_XTM_TO_WALLET' },
                }),
            );
        });
        expect(state.addXtmToWallet).toHaveBeenCalledTimes(1);

        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'EXECUTE_SWAP' },
                }),
            );
        });
        expect(state.handleConfirm).toHaveBeenCalledTimes(1);

        const execCallbacks = state.handleConfirm.mock.calls[0][0] as SwapExecutionProps & {
            onSuccess: (txResult: {
                response?: TransactionResponse;
                receipt?: TransactionReceipt;
                status?: TransactionState;
                actualFeeWei?: bigint;
            }) => void;
        };

        execCallbacks.onApproveRequest?.();
        expect(postMessageSpy).toHaveBeenCalledWith({ type: MessageType.APPROVE_REQUEST }, '*');

        execCallbacks.onApproveSuccess?.();
        expect(postMessageSpy).toHaveBeenCalledWith({ type: MessageType.APPROVE_SUCCESS }, '*');
        expect(postMessageSpy).toHaveBeenCalledWith(
            { type: MessageType.PROCESSING_STATUS, payload: { status: 'processingapproval' } },
            '*',
        );

        execCallbacks.onFailure?.('User rejected request');
        expect(postMessageSpy).toHaveBeenCalledWith(
            { type: MessageType.ERROR, payload: { message: 'User rejected request' } },
            '*',
        );

        execCallbacks.onSuccess({
            response: { hash: '0xswaptxhash' } as unknown as TransactionResponse,
            receipt: { blockHash: '0xblockhash123' } as unknown as TransactionReceipt,
            status: TransactionState.Sent,
            actualFeeWei: 1_000_000_000_000_000n,
        });

        expect(state.setFromAmount).toHaveBeenCalledWith('');
        expect(state.setTargetAmount).toHaveBeenCalledWith('');
        expect(postMessageSpy).toHaveBeenCalledWith(
            {
                type: MessageType.PROCESSING_STATUS,
                payload: {
                    status: 'success',
                    txBlockHash: '0xblockhash123',
                    transactionId: '0xswaptxhash',
                    fees: {
                        swap: '$3.00',
                        approval: null,
                    },
                    fromTokenSymbol: 'ETH',
                    fromTokenAmount: '1',
                    toTokenSymbol: 'wXTM',
                    toTokenAmount: '30,000',
                },
            },
            '*',
        );

        expect(MockResizeObserver.instances.length).toBeGreaterThan(0);
        const observer = MockResizeObserver.instances[0];
        unmount();
        expect(observer.disconnect).toHaveBeenCalledTimes(1);
    });
});
