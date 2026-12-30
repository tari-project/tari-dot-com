import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import { MessageType, postToParentIframe, useIframeMessage } from '../useIframeMessage';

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
