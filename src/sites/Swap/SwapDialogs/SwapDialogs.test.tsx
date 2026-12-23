import { act, fireEvent, render, screen } from '@testing-library/react';
import { ChainId, Ether, Token } from '@uniswap/sdk-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/theme/ThemeProvider';
import { EnabledTokensEnum } from '@/ui-shared/hooks/swap/lib/constants';
import type { SelectableTokenInfo } from '../useSwapData';
import { WalletButton } from './components/WalletButton/WalletButton';
import { TokenSelection } from './sections/TokenSelection/TokenSelection';
import { WalletContents } from './sections/WalletContents/WalletContents';
import { StatusHero } from './StatusHero/StatusHero';
import { StatusList } from './StatusList/StatusList';
import TransactionModal from './TransactionModal/TransactionModal';

const mockUseConnection = vi.fn();
const mockDisconnectMutate = vi.fn();

vi.mock('wagmi', () => ({
    useConnection: () => mockUseConnection(),
    useDisconnect: () => ({ mutate: mockDisconnectMutate }),
}));

const USDC_SDK_TOKEN = new Token(ChainId.MAINNET, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 6, 'USDC', 'USD Coin');
const WXTM_SDK_TOKEN = new Token(ChainId.MAINNET, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Tari');

const ETH_TOKEN: SelectableTokenInfo = {
    label: 'Ethereum',
    symbol: EnabledTokensEnum.ETH,
    address: null,
    iconSymbol: 'eth',
    definition: Ether.onChain(ChainId.MAINNET),
    balance: '1.25 ETH',
    usdValue: '$3,750.00',
    rawBalance: 1_250_000_000_000_000_000n,
    decimals: 18,
};

const USDC_TOKEN: SelectableTokenInfo = {
    label: 'USD Coin',
    symbol: EnabledTokensEnum.USDC,
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    iconSymbol: 'usdc',
    definition: USDC_SDK_TOKEN,
    decimals: 6,
};

const WXTM_TOKEN: SelectableTokenInfo = {
    label: 'Tari',
    symbol: EnabledTokensEnum.WXTM,
    address: '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958',
    iconSymbol: 'wxtm',
    definition: WXTM_SDK_TOKEN,
    balance: '500.00 wXTM',
    decimals: 18,
};

describe('SwapDialogs components', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUseConnection.mockReturnValue({
            address: '0xAbCdEf0123456789AbCdEf0123456789AbCdEf01',
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('TokenSelection', () => {
        it('omits wXTM from selectable payment tokens and supports mouse and keyboard selection', () => {
            const setIsOpen = vi.fn();
            const onSelectToken = vi.fn();

            render(
                <ThemeProvider>
                    <TokenSelection
                        isOpen={true}
                        setIsOpen={setIsOpen}
                        availableTokens={[ETH_TOKEN, USDC_TOKEN, WXTM_TOKEN]}
                        onSelectToken={onSelectToken}
                    />
                </ThemeProvider>,
            );

            expect(screen.getByRole('listbox', { name: 'Select a token' })).toBeTruthy();
            expect(screen.getByText('Ethereum')).toBeTruthy();
            expect(screen.getByText('USD Coin')).toBeTruthy();
            expect(screen.queryByText('wXTM')).toBeNull();

            const options = screen.getAllByRole('option');
            expect(options).toHaveLength(2);

            fireEvent.keyDown(options[1], { key: 'Enter' });
            expect(onSelectToken).toHaveBeenCalledWith(USDC_TOKEN);
            expect(setIsOpen).toHaveBeenCalledWith(false);

            setIsOpen.mockClear();
            onSelectToken.mockClear();

            fireEvent.click(options[0]);
            expect(onSelectToken).toHaveBeenCalledWith(ETH_TOKEN);
            expect(setIsOpen).toHaveBeenCalledWith(false);
        });

        it('displays empty-state copy when no selectable tokens exist and closes via Continue', () => {
            const setIsOpen = vi.fn();

            render(
                <ThemeProvider>
                    <TokenSelection isOpen={true} setIsOpen={setIsOpen} availableTokens={[]} onSelectToken={vi.fn()} />
                </ThemeProvider>,
            );

            expect(screen.getByText('No other tokens available')).toBeTruthy();
            fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
            expect(setIsOpen).toHaveBeenCalledWith(false);
        });
    });

    describe('WalletContents', () => {
        it('copies wallet address with transient feedback, renders fallback balances, and disconnects wallet', () => {
            vi.useFakeTimers();
            const writeText = vi.fn().mockResolvedValue(undefined);
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: { writeText },
            });

            const setIsOpen = vi.fn();

            render(
                <ThemeProvider>
                    <WalletContents isOpen={true} setIsOpen={setIsOpen} availableTokens={[ETH_TOKEN, USDC_TOKEN]} />
                </ThemeProvider>,
            );

            expect(screen.getByText('Wallet Connected')).toBeTruthy();
            expect(screen.getByText('1.25 ETH')).toBeTruthy();
            expect(screen.getByText('0.000 USDC')).toBeTruthy();

            fireEvent.click(screen.getByTitle('Copy address'));
            expect(writeText).toHaveBeenCalledWith('0xAbCdEf0123456789AbCdEf0123456789AbCdEf01');
            expect(screen.getByText('Copied!')).toBeTruthy();

            act(() => {
                vi.advanceTimersByTime(1600);
            });

            fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
            expect(mockDisconnectMutate).toHaveBeenCalledTimes(1);
            expect(setIsOpen).toHaveBeenCalledWith(false);
        });
    });

    describe('TransactionModal, WalletButton, StatusHero, and StatusList', () => {
        it('controls TransactionModal visibility, header buttons, and WalletButton disabled state', () => {
            const handleClose = vi.fn();
            const handleBack = vi.fn();
            const handleAction = vi.fn();

            const { rerender } = render(
                <ThemeProvider>
                    <TransactionModal show={false} title="Hidden Modal" handleClose={handleClose}>
                        <div>Hidden body</div>
                    </TransactionModal>
                </ThemeProvider>,
            );
            expect(screen.queryByText('Hidden body')).toBeNull();

            rerender(
                <ThemeProvider>
                    <TransactionModal
                        show={true}
                        title="Confirm Swap"
                        handleBack={handleBack}
                        handleClose={handleClose}
                    >
                        <WalletButton variant="primary" size="large" disabled={true} onClick={handleAction}>
                            Confirming...
                        </WalletButton>
                    </TransactionModal>
                </ThemeProvider>,
            );

            expect(screen.getByText('Confirm Swap')).toBeTruthy();
            const actionBtn = screen.getByRole('button', { name: 'Confirming...' });
            expect(actionBtn.hasAttribute('disabled')).toBe(true);
            fireEvent.click(actionBtn);
            expect(handleAction).not.toHaveBeenCalled();

            const headerButtons = screen.getAllByRole('button');
            fireEvent.click(headerButtons[0]);
            expect(handleBack).toHaveBeenCalledTimes(1);
            fireEvent.click(headerButtons[1]);
            expect(handleClose).toHaveBeenCalledTimes(1);
        });

        it('renders StatusHero and filters empty entries in StatusList while supporting external links', () => {
            const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

            render(
                <ThemeProvider>
                    <div>
                        <StatusHero icon={<span>OK</span>} title="Swap Complete">
                            Tokens transferred to your wallet.
                        </StatusHero>
                        <StatusList
                            entries={[
                                { label: 'Rate', value: '1 ETH = 30,000 wXTM', valueRight: '$3,000.00' },
                                { label: 'Empty Row', value: '' },
                                {
                                    label: 'Transaction',
                                    value: '0xabc...def',
                                    externalLink: 'https://etherscan.io/tx/0xabcdef',
                                },
                            ]}
                        />
                    </div>
                </ThemeProvider>,
            );

            expect(screen.getByText('Swap Complete')).toBeTruthy();
            expect(screen.getByText('Tokens transferred to your wallet.')).toBeTruthy();
            expect(screen.getByText('Rate')).toBeTruthy();
            expect(screen.getByText('$3,000.00')).toBeTruthy();
            expect(screen.queryByText('Empty Row')).toBeNull();

            fireEvent.click(screen.getByText('0xabc...def'));
            expect(openSpy).toHaveBeenCalledWith('https://etherscan.io/tx/0xabcdef');
            openSpy.mockRestore();
        });
    });
});
