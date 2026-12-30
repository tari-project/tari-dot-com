import { WalletClient, formatUnits as viemFormatUnits } from 'viem';
import { BrowserProvider, Signer as EthersSigner } from 'ethers';
import { CurrencyAmount, Token, NativeCurrency } from '@uniswap/sdk-core';
import { FeeAmount } from '@uniswap/v3-sdk';
import { formatNumberWithCommas } from '@/sites/Swap/helpers/formatNumberInputValues';

export async function walletClientToSigner(walletClient: WalletClient): Promise<EthersSigner | null> {
    const { account, chain, transport } = walletClient;
    if (!account || !chain || !transport) {
        console.warn('walletClientToSigner: Missing account, chain, or transport');
        return null;
    }
    try {
        const network = { chainId: chain.id, name: chain.name, ensAddress: chain.contracts?.ensRegistry?.address };
        const provider = new BrowserProvider(transport, network);
        return await provider.getSigner(account.address);
    } catch (e) {
        console.error('Error creating ethers signer:', e);
        return null;
    }
}

const MAX_INTL_FRACTION_DIGITS = 20;

function clampIntlFractionDigits(digits: number): number {
    if (!Number.isFinite(digits)) return 0;
    return Math.min(MAX_INTL_FRACTION_DIGITS, Math.max(0, Math.trunc(digits)));
}

export function formatThresholdDecimal(threshold: number): string {
    const raw = threshold.toString();
    if (!/[eE]/.test(raw)) {
        return raw;
    }
    const [mantissaPart, expPart] = raw.toLowerCase().split('e');
    const sign = mantissaPart.startsWith('-') ? '-' : '';
    const unsignedMantissa = mantissaPart.replace(/^[+-]/, '');
    const [intDigits, fracDigits = ''] = unsignedMantissa.split('.');
    const digits = intDigits + fracDigits;
    const decimalPos = intDigits.length + Number(expPart);

    if (decimalPos <= 0) {
        return `${sign}0.${'0'.repeat(-decimalPos)}${digits}`;
    }
    if (decimalPos >= digits.length) {
        return `${sign}${digits}${'0'.repeat(decimalPos - digits.length)}`;
    }
    return `${sign}${digits.slice(0, decimalPos)}.${digits.slice(decimalPos)}`;
}

export const formatNativeGasFee = (
    gasAmountWei: bigint | undefined,
    nativeDecimalsParam?: number,
    nativeSymbolParam?: string,
    minFractionDigits = 2,
): string | null => {
    const nativeDecimals = nativeDecimalsParam ?? 18;
    const nativeSymbol = nativeSymbolParam ?? 'ETH';
    if (gasAmountWei === undefined) return null;
    try {
        const formatted = viemFormatUnits(gasAmountWei, nativeDecimals);
        const numericValue = parseFloat(formatted);
        if (isNaN(numericValue)) return `${formatted} ${nativeSymbol}`;

        const clampedMin = clampIntlFractionDigits(minFractionDigits);
        const clampedMax = clampIntlFractionDigits(Math.max(clampedMin, 8));
        const formatter = new Intl.NumberFormat(undefined, {
            minimumFractionDigits: clampedMin,
            maximumFractionDigits: clampedMax,
        });
        return `${formatter.format(numericValue)} ${nativeSymbol}`;
    } catch {
        return null;
    }
};

export const fetchTokenPriceUSD = async (tokenSymbol: string): Promise<number | undefined> => {
    if (tokenSymbol !== 'ETH') return undefined;
    return fetch('https://rwa.y.at/miner/exchange-prices/hourly?instruments=ETH-USD')
        .then((response) => {
            if (response.ok === false) {
                throw new Error(`Failed to fetch token price: ${response.status}`);
            }
            return response.json();
        })
        .then((data: unknown) => {
            if (typeof data !== 'object' || data === null || !('ETH-USD' in data)) {
                throw new Error('Invalid token price response');
            }

            const price = data['ETH-USD'];
            if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
                throw new Error('Invalid ETH-USD price');
            }

            return price;
        })
        .catch((error) => {
            console.error('Error fetching token price:', error);
            return undefined;
        });
};

interface FormatBalanceOptions {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    displayThresholdMinVal?: number;
    locale?: string;
}

export const formatDisplayBalanceForSelectable = (
    rawBalance: bigint | undefined,
    decimals: number,
    symbol: string,
    options?: FormatBalanceOptions,
): string => {
    const {
        minimumFractionDigits = 2,
        maximumFractionDigits = 4,
        displayThresholdMinVal = 0.000001,
        locale = undefined,
    } = options || {};

    const clampedZeroDigits = clampIntlFractionDigits(minimumFractionDigits);

    if (rawBalance === undefined) {
        const zeroFormatter = new Intl.NumberFormat(locale, {
            minimumFractionDigits: clampedZeroDigits,
            maximumFractionDigits: clampedZeroDigits,
            useGrouping: true,
        });
        return `${zeroFormatter.format(0)} ${symbol}`;
    }

    const formattedUnitsStr = viemFormatUnits(rawBalance, decimals);
    const numericValue = parseFloat(formattedUnitsStr);

    if (isNaN(numericValue)) {
        const fallbackFormatter = new Intl.NumberFormat(locale, {
            minimumFractionDigits: clampedZeroDigits,
            maximumFractionDigits: clampedZeroDigits,
            useGrouping: true,
        });
        return `${fallbackFormatter.format(0)} ${symbol}`;
    }

    if (displayThresholdMinVal > 0 && numericValue > 0 && numericValue < displayThresholdMinVal) {
        return `< ${formatThresholdDecimal(displayThresholdMinVal)} ${symbol}`;
    }

    const actualMaxFractionDigits = clampIntlFractionDigits(Math.min(maximumFractionDigits, decimals));
    const actualMinFractionDigits = clampIntlFractionDigits(Math.min(minimumFractionDigits, actualMaxFractionDigits));

    const formatter = new Intl.NumberFormat(locale, {
        minimumFractionDigits: actualMinFractionDigits,
        maximumFractionDigits: actualMaxFractionDigits,
        useGrouping: true,
    });

    return `${formatter.format(numericValue)} ${symbol}`;
};

export function formatAmountSmartly(
    amount: CurrencyAmount<Token | NativeCurrency> | undefined,
    options?: {
        significantDigitsForSmall?: number;
        fixedDecimalsForBig?: number;
        bigNumberThreshold?: number;
        displayThresholdMinVal?: number;
    },
): string {
    if (!amount) {
        return '';
    }
    const {
        significantDigitsForSmall = 6,
        fixedDecimalsForBig = 4,
        bigNumberThreshold = 100.0,
        displayThresholdMinVal = 0.000001,
    } = options || {};

    const valueStr = amount.toExact();
    const valueNum = parseFloat(valueStr);

    const safeFixedDecimals = Math.max(0, Math.trunc(fixedDecimalsForBig));
    const safeSignificantDigits = Math.max(1, Math.trunc(significantDigitsForSmall));

    if (isNaN(valueNum)) return '';
    if (valueNum === 0) return formatNumberWithCommas(amount.toFixed(safeFixedDecimals));

    const absValueNum = Math.abs(valueNum);

    if (displayThresholdMinVal > 0 && absValueNum < displayThresholdMinVal) {
        return `< ${formatThresholdDecimal(displayThresholdMinVal)}`;
    }
    if (absValueNum >= bigNumberThreshold) return formatNumberWithCommas(amount.toFixed(safeFixedDecimals));
    return formatNumberWithCommas(amount.toSignificant(safeSignificantDigits));
}

export function encodePath(tokens: `0x${string}`[], fees: FeeAmount[]): `0x${string}` {
    if (tokens.length !== fees.length + 1) {
        throw new Error('Path encoding error: tokens length must be fees length + 1');
    }
    let encoded = tokens[0];
    for (let i = 0; i < fees.length; i++) {
        encoded += fees[i].toString(16).padStart(6, '0') + tokens[i + 1].substring(2);
    }
    return encoded as `0x${string}`;
}
