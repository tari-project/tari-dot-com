'use client';
import { memo, useMemo, useRef, useState, useEffect } from 'react';

import {
    ConnectedWalletWrapper,
    CurrentStep,
    HeaderItem,
    HeaderWrapper,
    StepHeader,
    SubmitButtonWrapper,
    SwapAmountInput,
    SwapDirection,
    SwapDirectionWrapper,
    SwapOption,
    SwapOptionAmount,
    SwapOptionCurrency,
    SwapErrorMessage,
    SwapsContainer,
    OptionContainer,
    SwapOptionCurrencyContianer,
    BottomWrapper,
    SwapLabel,
    SwapInfo,
    // MaxButton,
} from './Swap.styles';
import { useConnect, useConnection, useConnectors } from 'wagmi';
import { useSwapData } from './useSwapData';
import { useAdaptiveFontSize } from '@/ui-shared/hooks/useAdaptiveFontSize';
import { truncateMiddle } from '../tari-dot-com/utils/truncateMiddle';
import { EnabledTokensEnum } from '@/ui-shared/hooks/swap/lib/constants';
import { TokenSelection } from './SwapDialogs/sections/TokenSelection/TokenSelection';
import { WalletContents } from './SwapDialogs/sections/WalletContents/WalletContents';
import { WalletButton } from './SwapDialogs/components/WalletButton/WalletButton';
import { ArrowIcon } from './SwapDialogs/icons/elements/ArrowIcon';
import { ChevronSVG } from './SwapDialogs/icons/chevron';
import { MessageType, postToParentIframe, useIframeMessage } from '@/ui-shared/hooks/swap/useIframeMessage';
import { TransactionResponse, TransactionReceipt, ethers } from 'ethers';
import { TransactionState } from '@/ui-shared/hooks/swap/lib/providers';
import { useUIStore } from '@/stores/useUiStore';
import { getCurrencyIcon } from './SwapDialogs/helpers/getIcon';
import { formatNumberWithCommas } from './helpers/formatNumberInputValues';
// import { GasIcon } from './SwapDialogs/icons/gasIcon';

export const Swap = memo(function Swap() {
    const [openWallet, setOpenWallet] = useState(false);
    const connectedAccount = useConnection();
    const connectors = useConnectors();
    const connect = useConnect();

    const { setTheme } = useUIStore();

    const onOpenWalletConnect = () => {
        postToParentIframe({ type: MessageType.WALLET_CONNECT, payload: { open: true } });
    };

    const onCloseWalletConnect = () => {
        postToParentIframe({ type: MessageType.WALLET_CONNECT, payload: { open: false } });
    };

    const {
        notEnoughBalance,
        ethTokenDisplay,
        xtmTokenDisplay,
        isLoading,
        ethTokenAmount,
        wxtmAmount,
        uiDirection,
        transaction,
        tokenSelectOpen,
        selectableFromTokens,
        error,
        lastUpdatedField,
        ethUsdPrice,
        addXtmToWallet,
        setFromAmount,
        setTargetAmount,
        handleToggleUiDirection,
        handleConfirm,
        setTokenSelectOpen,
        handleSelectFromToken,
    } = useSwapData();

    const slippage = useMemo(() => {
        if (transaction.priceImpact) {
            return Number(transaction.priceImpact.replace('%', ''));
        }
        return null;
    }, [transaction]);

    const onApproveRequest = () => {
        postToParentIframe({ type: MessageType.APPROVE_REQUEST });
    };

    const onApproveSuccess = () => {
        postToParentIframe({ type: MessageType.APPROVE_SUCCESS });
        postToParentIframe({ type: MessageType.PROCESSING_STATUS, payload: { status: 'processingapproval' } });
    };

    const onFailure = (message?: string) => {
        postToParentIframe({ type: MessageType.ERROR, payload: { message: message || 'Swap execution failed.' } });
    };

    useEffect(() => {
        const isOpen = tokenSelectOpen || openWallet;
        postToParentIframe({ type: MessageType.SET_FULLSCREEN, payload: { open: isOpen } });
    }, [openWallet, tokenSelectOpen]);

    const networkFeeUsd = useMemo(() => {
        // transaction.networkFee is now the fee in ETH, not gas units.
        if (transaction.networkFee && ethUsdPrice) {
            const feeEth = parseFloat(transaction.networkFee);
            const feeUsd = feeEth * ethUsdPrice;
            return `$${feeUsd.toFixed(2)}`;
        }
        return null;
    }, [transaction.networkFee, ethUsdPrice]);

    const onSuccess = (txResult: {
        response?: TransactionResponse;
        receipt?: TransactionReceipt;
        status?: TransactionState;
        actualFeeWei?: bigint;
    }) => {
        setFromAmount('');
        setTargetAmount('');

        const payedFeeInEth = txResult.actualFeeWei ? ethers.formatEther(txResult.actualFeeWei) : 0;
        const swapFeeUsd = ethUsdPrice && payedFeeInEth ? Number(payedFeeInEth) * ethUsdPrice : null;

        postToParentIframe({
            type: MessageType.PROCESSING_STATUS,
            payload: {
                status: 'success',
                txBlockHash: txResult.receipt?.blockHash as `0x${string}`,
                transactionId: txResult.response?.hash,
                fees: {
                    swap: swapFeeUsd ? `$${swapFeeUsd.toFixed(2)}` : null,
                    approval: null,
                },
                fromTokenSymbol: uiDirection === 'toXtm' ? ethTokenDisplay?.symbol : xtmTokenDisplay?.symbol,
                fromTokenAmount: formatNumberWithCommas(uiDirection === 'toXtm' ? ethTokenAmount : wxtmAmount),
                toTokenSymbol: uiDirection === 'toXtm' ? xtmTokenDisplay?.symbol : ethTokenDisplay?.symbol,
                toTokenAmount: formatNumberWithCommas(uiDirection === 'toXtm' ? wxtmAmount : ethTokenAmount),
            },
        });
    };

    const handleReviewSwap = () => {
        if (connectedAccount.address) {
            let { amount, targetAmount } = transaction;
            if (transaction.direction === 'fromXtm') {
                amount = transaction.targetAmount;
                targetAmount = transaction.amount;
            }

            postToParentIframe({
                type: MessageType.CONFIRM_REQUEST,
                payload: {
                    toTokenDisplay: xtmTokenDisplay,
                    fromTokenDisplay: ethTokenDisplay,
                    transaction: {
                        ...transaction,
                        amount,
                        targetAmount,
                        networkFee: networkFeeUsd,
                        networkFeeNative: transaction.networkFee,
                    },
                    toTokenSymbol: xtmTokenDisplay?.symbol,
                },
            });
        } else {
            const connector = connectors.find(({ id }) => id === 'walletConnect');
            if (!connector) return;

            connect.mutate(
                { connector },
                {
                    onSuccess: onCloseWalletConnect,
                    onError: onCloseWalletConnect,
                },
            );
            onOpenWalletConnect();
        }
    };

    useIframeMessage((event) => {
        if (!event.data || typeof event.data !== 'object') return;
        switch (event.data.type) {
            case 'EXECUTE_SWAP':
                console.info('EXECUTE_SWAP', event.data);
                handleConfirm({ onApproveRequest, onApproveSuccess, onFailure, onSuccess });
                break;
            case 'SET_THEME':
                if (!event.data.payload?.theme) return;
                setTheme(event.data.payload.theme);
                break;
            case 'ADD_XTM_TO_WALLET':
                addXtmToWallet();
                break;
        }
    });

    const disabled = useMemo(() => {
        const hasAmount = Number(ethTokenAmount) > 0 || Number(wxtmAmount) > 0; // Check if either has a positive amount
        return Boolean(isLoading || !hasAmount || notEnoughBalance);
    }, [isLoading, notEnoughBalance, ethTokenAmount, wxtmAmount]);

    const buttonCopy = useMemo(() => {
        if (!connectedAccount.address) {
            return 'Connect wallet';
        }
        if (notEnoughBalance) return 'Insufficient balance';
        if (isLoading) return 'Loading...';
        return 'Review swap';
    }, [connectedAccount.address, isLoading, notEnoughBalance]);

    // Ref for the root container to observe height changes
    const containerRef = useRef<HTMLDivElement>(null);

    // Refs for the input elements
    const fromInputRef = useRef<HTMLInputElement>(null);
    const toInputRef = useRef<HTMLInputElement>(null);

    // Notify parent window on height changes
    useEffect(() => {
        if (!containerRef.current) return;

        const notifyParent = () => {
            if (containerRef.current && containerRef.current.offsetHeight) {
                postToParentIframe({
                    type: MessageType.SWAP_HEIGHT_CHANGE,
                    payload: { height: containerRef.current.offsetHeight + 10 },
                });
            }
        };

        // Initial notify
        notifyParent();

        const resizeObserver = new window.ResizeObserver(() => {
            notifyParent();
        });

        resizeObserver.observe(containerRef.current);

        return () => {
            resizeObserver.disconnect();
        };
    }, []);

    // Use the hook for each input
    const fromInputFontSize = useAdaptiveFontSize({
        inputValue: ethTokenAmount,
        inputRef: fromInputRef,
        maxFontSize: 36,
    });

    const toInputFontSize = useAdaptiveFontSize({
        inputValue: wxtmAmount,
        inputRef: toInputRef,
        maxFontSize: 36,
    });

    const xtmTokenInputMarkup = useMemo(() => {
        return (
            <OptionContainer>
                <SwapOption>
                    <SwapLabel>{uiDirection === 'toXtm' ? 'Receive (estimated)' : 'Sell'}</SwapLabel>
                    <SwapOptionAmount>
                        <SwapAmountInput
                            ref={toInputRef} // Assign ref
                            type="text"
                            $error={uiDirection === 'fromXtm' ? notEnoughBalance : false}
                            $loading={isLoading && lastUpdatedField === 'ethTokenField'}
                            inputMode="decimal"
                            placeholder="0.00"
                            onChange={(e) => setTargetAmount(e.target.value)}
                            value={formatNumberWithCommas(wxtmAmount)}
                            $dynamicFontSize={toInputFontSize} // Pass dynamic font size
                        />
                        <SwapOptionCurrencyContianer>
                            <SwapOptionCurrency>
                                {getCurrencyIcon({ symbol: EnabledTokensEnum.WXTM, width: 25 })}
                                <span>{'wXTM'}</span>
                                <span />
                            </SwapOptionCurrency>
                        </SwapOptionCurrencyContianer>
                    </SwapOptionAmount>
                    <BottomWrapper>
                        <div />
                        <span>
                            {xtmTokenDisplay?.balance}

                            {
                                // {uiDirection === 'fromXtm' && toTokenDisplay?.balance && <MaxButton onClick={onMaxClick}>MAX</MaxButton>}
                            }
                        </span>
                    </BottomWrapper>
                </SwapOption>
            </OptionContainer>
        );
    }, [
        isLoading,
        lastUpdatedField,
        notEnoughBalance,
        setTargetAmount,
        toInputFontSize,
        xtmTokenDisplay,
        uiDirection,
        wxtmAmount,
    ]);

    const ethTokenInputMarkup = useMemo(() => {
        let usdValue = 0;
        if (ethUsdPrice && ethTokenDisplay?.symbol === 'ETH') {
            usdValue = ethUsdPrice * Number(ethTokenAmount);
        }

        return (
            <OptionContainer>
                <SwapOption $paddingBottom={25}>
                    <SwapLabel>{uiDirection === 'toXtm' ? 'Sell' : 'Receive (estimated)'}</SwapLabel>
                    <SwapOptionAmount>
                        <SwapAmountInput
                            ref={fromInputRef} // Assign ref
                            type="text"
                            $error={uiDirection === 'toXtm' ? notEnoughBalance : false}
                            $loading={isLoading && lastUpdatedField === 'wxtmField'}
                            inputMode="decimal"
                            placeholder="0.00"
                            onChange={(e) => setFromAmount(e.target.value)}
                            value={formatNumberWithCommas(ethTokenAmount)}
                            $dynamicFontSize={fromInputFontSize} // Pass dynamic font size
                        />
                        <SwapOptionCurrencyContianer>
                            <SwapOptionCurrency $clickable={true} onClick={() => setTokenSelectOpen(true)}>
                                {getCurrencyIcon({
                                    symbol: ethTokenDisplay?.symbol || EnabledTokensEnum.ETH,
                                    width: 25,
                                })}
                                <span>{ethTokenDisplay?.symbol || 'ETH'}</span>
                                <ChevronSVG width={8} />
                            </SwapOptionCurrency>
                        </SwapOptionCurrencyContianer>
                    </SwapOptionAmount>
                    <BottomWrapper>
                        {usdValue > 0 ? <span>${usdValue.toFixed(2)}</span> : <div> </div>}
                        <span>
                            {ethTokenDisplay?.balance}

                            {
                                //{uiDirection === 'toXtm' && fromTokenDisplay?.balance && <MaxButton onClick={onMaxClick}>MAX</MaxButton>}
                            }
                        </span>
                    </BottomWrapper>
                </SwapOption>
            </OptionContainer>
        );
    }, [
        ethTokenAmount,
        ethUsdPrice,
        fromInputFontSize,
        ethTokenDisplay,
        isLoading,
        lastUpdatedField,
        notEnoughBalance,
        setFromAmount,
        setTokenSelectOpen,
        uiDirection,
    ]);

    return (
        <SwapsContainer ref={containerRef}>
            <HeaderWrapper>
                <HeaderItem>
                    <StepHeader>Enter amount</StepHeader>
                    <CurrentStep>
                        Step <strong>{'1'}</strong> {'/2'}
                    </CurrentStep>
                </HeaderItem>
                {ethTokenDisplay && connectedAccount.address ? (
                    <ConnectedWalletWrapper onClick={() => setOpenWallet(true)}>
                        <>
                            {getCurrencyIcon({ symbol: EnabledTokensEnum.ETH, width: 20 })}
                            {truncateMiddle((connectedAccount?.address as `0x${string}`) || '', 6)}
                        </>
                    </ConnectedWalletWrapper>
                ) : null}
            </HeaderWrapper>
            {uiDirection === 'toXtm' ? ethTokenInputMarkup : xtmTokenInputMarkup}
            <SwapDirection>
                <SwapDirectionWrapper $direction={'toXtm'} onClick={handleToggleUiDirection}>
                    <ArrowIcon width={15} />
                </SwapDirectionWrapper>
            </SwapDirection>
            {uiDirection === 'toXtm' ? xtmTokenInputMarkup : ethTokenInputMarkup}
            {slippage && Number(slippage) > 0.5 && (
                <SwapErrorMessage style={{ color: '#FFA500' }}>
                    Warning: Slippage is high ({Number(slippage).toFixed(2)}%). Your received amount may differ.
                </SwapErrorMessage>
            )}
            {transaction.executionPrice && Number(ethTokenAmount) > 0 && Number(wxtmAmount) > 0 ? (
                <SwapInfo>
                    <span>{transaction.executionPrice}</span>
                    {
                        // <span>
                        //     {networkFeeUsd ? <>
                        //         <GasIcon width={15} />
                        //         {networkFeeUsd}
                        //     </> : null}
                        // </span>
                    }
                </SwapInfo>
            ) : null}
            {error && <SwapErrorMessage> {error} </SwapErrorMessage>}

            <SubmitButtonWrapper>
                <WalletButton
                    variant="primary"
                    onClick={handleReviewSwap}
                    size="xl"
                    disabled={disabled && !!connectedAccount.address}
                >
                    {buttonCopy}
                </WalletButton>
            </SubmitButtonWrapper>

            {/* --- Floating Elements --- */}
            <TokenSelection
                isOpen={tokenSelectOpen}
                setIsOpen={setTokenSelectOpen}
                availableTokens={selectableFromTokens}
                onSelectToken={handleSelectFromToken}
            />
            <WalletContents isOpen={openWallet} setIsOpen={setOpenWallet} availableTokens={selectableFromTokens} />
            {/* --- END Floating Elements --- */}
        </SwapsContainer>
    );
});
