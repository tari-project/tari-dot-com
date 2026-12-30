import { encodeFunctionData, encodePacked } from 'viem';

import { swapRouter02AbiJson } from './constants';
import { TradeLeg } from './types';

export function isAbortError(error: unknown): boolean {
    return error instanceof Error && (error.name === 'AbortError' || error.message.toLowerCase().includes('aborted'));
}

/**
 * Encodes a Uniswap V3 multi-hop path.
 * exactInput expects tokenIn -> fee -> ... -> tokenOut;
 * exactOutput expects the exact reverse: tokenOut -> fee -> ... -> tokenIn.
 */
export function encodeV3Path(path: TradeLeg[], isExactInput: boolean): `0x${string}` {
    if (path.length === 0) {
        throw new Error('Cannot encode an empty Uniswap V3 path.');
    }

    const orderedLegs = isExactInput ? path : [...path].reverse();
    const types: string[] = ['address'];
    const values: (`0x${string}` | number)[] = [
        (isExactInput ? orderedLegs[0].tokenIn.address : orderedLegs[0].tokenOut.address) as `0x${string}`,
    ];

    for (const leg of orderedLegs) {
        types.push('uint24', 'address');
        values.push(leg.fee, (isExactInput ? leg.tokenOut.address : leg.tokenIn.address) as `0x${string}`);
    }

    return encodePacked(types, values);
}

export interface BuildSwapRouter02CalldataArgs {
    path: TradeLeg[];
    isExactInput: boolean;
    isInputNative: boolean;
    isOutputNative: boolean;
    swapRouterAddress: `0x${string}`;
    userAccountAddress?: `0x${string}`;
    deadline: bigint;
    amountIn: bigint;
    amountOut: bigint;
    amountOutMinimum: bigint;
    amountInMaximum: bigint;
}

export interface BuiltSwapCalldata {
    data: `0x${string}`;
    value: bigint;
}

/**
 * Builds SwapRouter02 multicall calldata with an enforced on-chain deadline.
 * Returns undefined when no recipient account address is connected so callers
 * never submit swaps that burn tokens to zeroAddress or trap WETH in the router.
 */
export function buildSwapRouter02Calldata({
    path,
    isExactInput,
    isInputNative,
    isOutputNative,
    swapRouterAddress,
    userAccountAddress,
    deadline,
    amountIn,
    amountOut,
    amountOutMinimum,
    amountInMaximum,
}: BuildSwapRouter02CalldataArgs): BuiltSwapCalldata | undefined {
    if (!userAccountAddress || path.length === 0) {
        return undefined;
    }

    const swapRecipient = isOutputNative ? swapRouterAddress : userAccountAddress;
    const commands: `0x${string}`[] = [];

    if (path.length === 1) {
        const leg = path[0];
        if (isExactInput) {
            commands.push(
                encodeFunctionData({
                    abi: swapRouter02AbiJson,
                    functionName: 'exactInputSingle',
                    args: [
                        {
                            tokenIn: leg.tokenIn.address as `0x${string}`,
                            tokenOut: leg.tokenOut.address as `0x${string}`,
                            fee: leg.fee,
                            recipient: swapRecipient,
                            amountIn,
                            amountOutMinimum,
                            sqrtPriceLimitX96: 0n,
                        },
                    ],
                }),
            );
        } else {
            commands.push(
                encodeFunctionData({
                    abi: swapRouter02AbiJson,
                    functionName: 'exactOutputSingle',
                    args: [
                        {
                            tokenIn: leg.tokenIn.address as `0x${string}`,
                            tokenOut: leg.tokenOut.address as `0x${string}`,
                            fee: leg.fee,
                            recipient: swapRecipient,
                            amountOut,
                            amountInMaximum,
                            sqrtPriceLimitX96: 0n,
                        },
                    ],
                }),
            );
        }
    } else {
        const encodedPath = encodeV3Path(path, isExactInput);
        if (isExactInput) {
            commands.push(
                encodeFunctionData({
                    abi: swapRouter02AbiJson,
                    functionName: 'exactInput',
                    args: [
                        {
                            path: encodedPath,
                            recipient: swapRecipient,
                            amountIn,
                            amountOutMinimum,
                        },
                    ],
                }),
            );
        } else {
            commands.push(
                encodeFunctionData({
                    abi: swapRouter02AbiJson,
                    functionName: 'exactOutput',
                    args: [
                        {
                            path: encodedPath,
                            recipient: swapRecipient,
                            amountOut,
                            amountInMaximum,
                        },
                    ],
                }),
            );
        }
    }

    if (isOutputNative) {
        const amountToUnwrap = isExactInput ? amountOutMinimum : amountOut;
        commands.push(
            encodeFunctionData({
                abi: swapRouter02AbiJson,
                functionName: 'unwrapWETH9',
                args: [amountToUnwrap, userAccountAddress],
            }),
        );
    }

    if (isInputNative && !isExactInput) {
        commands.push(
            encodeFunctionData({
                abi: swapRouter02AbiJson,
                functionName: 'refundETH',
            }),
        );
    }

    const value = isInputNative ? (isExactInput ? amountIn : amountInMaximum) : 0n;
    const data = encodeFunctionData({
        abi: swapRouter02AbiJson,
        functionName: 'multicall',
        args: [deadline, commands],
    });

    return { data, value };
}
