import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { ChainId, Token } from '@uniswap/sdk-core';
import { FeeAmount } from '@uniswap/v3-sdk';
import { decodeFunctionData, encodePacked } from 'viem';

import { swapRouter02AbiJson } from '../lib/constants';
import { buildSwapRouter02Calldata, encodeV3Path, isAbortError } from '../lib/swapCalldata';
import { postToParentIframe, useIframeMessage, MessageType } from '../useIframeMessage';

const WETH = new Token(ChainId.MAINNET, '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', 18, 'WETH', 'Wrapped Ether');
const USDT = new Token(ChainId.MAINNET, '0xdAC17F958D2ee523a2206206994597C13D831ec7', 6, 'USDT', 'Tether');
const WXTM = new Token(ChainId.MAINNET, '0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958', 18, 'wXTM', 'Tari');

const ROUTER = '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45' as const;
const USER = '0x1111111111111111111111111111111111111111' as const;
const DEADLINE = 1_800_000_000n;

describe('swapCalldata', () => {
    it('encodes exactInput multi-hop path forward and exactOutput multi-hop path in reverse', () => {
        const path = [
            { tokenIn: USDT, tokenOut: WETH, fee: FeeAmount.LOW },
            { tokenIn: WETH, tokenOut: WXTM, fee: FeeAmount.MEDIUM },
        ];

        const forward = encodeV3Path(path, true);
        expect(forward).toBe(
            encodePacked(
                ['address', 'uint24', 'address', 'uint24', 'address'],
                [
                    USDT.address as `0x${string}`,
                    FeeAmount.LOW,
                    WETH.address as `0x${string}`,
                    FeeAmount.MEDIUM,
                    WXTM.address as `0x${string}`,
                ],
            ),
        );

        const reversed = encodeV3Path(path, false);
        expect(reversed).toBe(
            encodePacked(
                ['address', 'uint24', 'address', 'uint24', 'address'],
                [
                    WXTM.address as `0x${string}`,
                    FeeAmount.MEDIUM,
                    WETH.address as `0x${string}`,
                    FeeAmount.LOW,
                    USDT.address as `0x${string}`,
                ],
            ),
        );
    });

    it('returns undefined when userAccountAddress is missing to prevent zeroAddress burns or trapped WETH', () => {
        const result = buildSwapRouter02Calldata({
            path: [{ tokenIn: WXTM, tokenOut: WETH, fee: FeeAmount.MEDIUM }],
            isExactInput: true,
            isInputNative: false,
            isOutputNative: true,
            swapRouterAddress: ROUTER,
            userAccountAddress: undefined,
            deadline: DEADLINE,
            amountIn: 1000n,
            amountOut: 500n,
            amountOutMinimum: 497n,
            amountInMaximum: 1000n,
        });

        expect(result).toBeUndefined();
    });

    it('wraps single-hop swaps in multicall(deadline, commands) to enforce on-chain deadline', () => {
        const result = buildSwapRouter02Calldata({
            path: [{ tokenIn: WETH, tokenOut: WXTM, fee: FeeAmount.MEDIUM }],
            isExactInput: true,
            isInputNative: true,
            isOutputNative: false,
            swapRouterAddress: ROUTER,
            userAccountAddress: USER,
            deadline: DEADLINE,
            amountIn: 1000n,
            amountOut: 5000n,
            amountOutMinimum: 4975n,
            amountInMaximum: 1000n,
        });

        expect(result).toBeDefined();
        expect(result!.value).toBe(1000n);

        const outer = decodeFunctionData({ abi: swapRouter02AbiJson, data: result!.data });
        expect(outer.functionName).toBe('multicall');
        expect(outer.args).toHaveLength(2);
        expect(outer.args![0]).toBe(DEADLINE);

        const innerCommands = outer.args![1] as `0x${string}`[];
        expect(innerCommands).toHaveLength(1);

        const inner = decodeFunctionData({ abi: swapRouter02AbiJson, data: innerCommands[0] });
        expect(inner.functionName).toBe('exactInputSingle');
        expect((inner.args![0] as { recipient: string; amountOutMinimum: bigint }).recipient).toBe(USER);
        expect((inner.args![0] as { amountOutMinimum: bigint }).amountOutMinimum).toBe(4975n);
    });

    it('encodes reversed path, amountInMaximum with slippage, and refundETH() for native ETH exactOutput swaps', () => {
        const path = [
            { tokenIn: WETH, tokenOut: USDT, fee: FeeAmount.LOW },
            { tokenIn: USDT, tokenOut: WXTM, fee: FeeAmount.HIGH },
        ];

        const result = buildSwapRouter02Calldata({
            path,
            isExactInput: false,
            isInputNative: true,
            isOutputNative: false,
            swapRouterAddress: ROUTER,
            userAccountAddress: USER,
            deadline: DEADLINE,
            amountIn: 1000n,
            amountOut: 2500n,
            amountOutMinimum: 2487n,
            amountInMaximum: 1005n,
        });

        expect(result).toBeDefined();
        expect(result!.value).toBe(1005n);

        const outer = decodeFunctionData({ abi: swapRouter02AbiJson, data: result!.data });
        expect(outer.functionName).toBe('multicall');
        expect(outer.args![0]).toBe(DEADLINE);

        const innerCommands = outer.args![1] as `0x${string}`[];
        expect(innerCommands).toHaveLength(2);

        const swapCall = decodeFunctionData({ abi: swapRouter02AbiJson, data: innerCommands[0] });
        expect(swapCall.functionName).toBe('exactOutput');
        const swapParams = swapCall.args![0] as {
            path: `0x${string}`;
            recipient: string;
            amountOut: bigint;
            amountInMaximum: bigint;
        };
        expect(swapParams.path).toBe(encodeV3Path(path, false));
        expect(swapParams.recipient).toBe(USER);
        expect(swapParams.amountOut).toBe(2500n);
        expect(swapParams.amountInMaximum).toBe(1005n);

        const refundCall = decodeFunctionData({ abi: swapRouter02AbiJson, data: innerCommands[1] });
        expect(refundCall.functionName).toBe('refundETH');
    });

    it('appends unwrapWETH9 targeting userAccountAddress when output is native ETH', () => {
        const result = buildSwapRouter02Calldata({
            path: [{ tokenIn: WXTM, tokenOut: WETH, fee: FeeAmount.MEDIUM }],
            isExactInput: true,
            isInputNative: false,
            isOutputNative: true,
            swapRouterAddress: ROUTER,
            userAccountAddress: USER,
            deadline: DEADLINE,
            amountIn: 10_000n,
            amountOut: 2000n,
            amountOutMinimum: 1990n,
            amountInMaximum: 10_000n,
        });

        expect(result).toBeDefined();
        expect(result!.value).toBe(0n);

        const outer = decodeFunctionData({ abi: swapRouter02AbiJson, data: result!.data });
        const innerCommands = outer.args![1] as `0x${string}`[];
        expect(innerCommands).toHaveLength(2);

        const swapCall = decodeFunctionData({ abi: swapRouter02AbiJson, data: innerCommands[0] });
        expect((swapCall.args![0] as { recipient: string }).recipient).toBe(ROUTER);

        const unwrapCall = decodeFunctionData({ abi: swapRouter02AbiJson, data: innerCommands[1] });
        expect(unwrapCall.functionName).toBe('unwrapWETH9');
        expect(unwrapCall.args).toEqual([1990n, USER]);
    });

    it('matches abort errors case-insensitively', () => {
        expect(isAbortError(new Error('Aborted'))).toBe(true);
        expect(isAbortError(new Error('Request aborted by caller'))).toBe(true);
        const domAbort = new Error('cancelled');
        domAbort.name = 'AbortError';
        expect(isAbortError(domAbort)).toBe(true);
        expect(isAbortError(new Error('RPC timeout'))).toBe(false);
        expect(isAbortError('Aborted')).toBe(false);
    });
});

describe('useIframeMessage', () => {
    it('ignores null/non-object payloads, non-parent sources, and disallowed origins', () => {
        const handler = vi.fn();
        const fakeParent = { postMessage: vi.fn() } as unknown as Window;
        const originalParent = window.parent;
        Object.defineProperty(window, 'parent', { configurable: true, value: fakeParent });

        try {
            const { unmount } = renderHook(() => useIframeMessage(handler, ['https://tari.com']));

            // Wrong source
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'EXECUTE_SWAP' },
                    origin: 'https://tari.com',
                    source: window,
                }),
            );
            // Wrong origin
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'EXECUTE_SWAP' },
                    origin: 'https://evil.example',
                    source: fakeParent,
                }),
            );
            // Null or malformed payload
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: null,
                    origin: 'https://tari.com',
                    source: fakeParent,
                }),
            );
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { missingType: true },
                    origin: 'https://tari.com',
                    source: fakeParent,
                }),
            );
            expect(handler).not.toHaveBeenCalled();

            // Valid parent message
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: { type: 'SET_THEME', payload: { theme: 'dark' } },
                    origin: 'https://tari.com',
                    source: fakeParent,
                }),
            );
            expect(handler).toHaveBeenCalledTimes(1);

            postToParentIframe({ type: MessageType.APPROVE_SUCCESS }, 'https://tari.com');
            expect(fakeParent.postMessage).toHaveBeenCalledWith(
                { type: MessageType.APPROVE_SUCCESS },
                'https://tari.com',
            );

            unmount();
        } finally {
            Object.defineProperty(window, 'parent', { configurable: true, value: originalParent });
        }
    });
});
