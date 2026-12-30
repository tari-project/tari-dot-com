import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Signer as EthersSigner, TransactionRequest as EthersTransactionRequest } from 'ethers';
import {
    escapeXml,
    formatSitemapXml,
    pickLatestValidDate,
    resolveRouteLastModified,
} from '../../../scripts/generate-sitemap';
import { truncateMiddle } from '@/sites/tari-dot-com/utils/truncateMiddle';
import { mapBlocksResponse } from './useBlocks';
import { fetchExchangeData } from './fetchExchangeData';
import { sendTransactionWithWagmiSigner, TransactionState } from '@/ui-shared/hooks/swap/lib/providers';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('truncateMiddle', () => {
    it('does not expand or duplicate characters when input is shorter than start + end + ellipsis', () => {
        expect(truncateMiddle('0x12345678', 6)).toBe('0x12345678');
        expect(truncateMiddle('abcdefgh', 5)).toBe('abcdefgh');
        expect(truncateMiddle('0x1234567890abc', 6)).toBe('0x1234567890abc');
    });

    it('truncates long strings preserving start and end segments', () => {
        expect(truncateMiddle('0x1234567890abcdef1234567890abcdef12345678', 6)).toBe('0x1234...345678');
        expect(truncateMiddle('0x1234567890abcdef', 4, 6)).toBe('0x1234...cdef');
    });

    it('respects explicit startNum = 0 and clamps negative lengths', () => {
        expect(truncateMiddle('0x1234567890abcdef', 4, 0)).toBe('...cdef');
        expect(truncateMiddle('0x1234567890abcdef', 0, 4)).toBe('0x12...');
        expect(truncateMiddle('0x1234567890', -5, -2)).toBe('...');
    });
});

describe('mapBlocksResponse', () => {
    it('returns empty array when stats payload is missing or non-array', () => {
        expect(mapBlocksResponse(null)).toEqual([]);
        expect(mapBlocksResponse({})).toEqual([]);
        expect(mapBlocksResponse({ stats: 'invalid' })).toEqual([]);
    });

    it('parses formatted rewards and avoids NaN or crashes on malformed totalCoinbaseXtm', () => {
        const result = mapBlocksResponse({
            stats: [
                {
                    height: '100',
                    timestamp: '2026-01-01T00:00:00Z',
                    totalCoinbaseXtm: '1,234.56',
                    numCoinbases: 3,
                    numOutputsNoCoinbases: 7,
                },
                {
                    height: '101',
                    timestamp: '2026-01-01T00:02:00Z',
                    totalCoinbaseXtm: undefined,
                    numCoinbases: 1,
                    numOutputsNoCoinbases: 0,
                },
                {
                    height: '102',
                    timestamp: '2026-01-01T00:04:00Z',
                    totalCoinbaseXtm: 'not-a-number',
                    numCoinbases: 2,
                    numOutputsNoCoinbases: 1,
                },
            ],
        });

        expect(result).toHaveLength(3);
        expect(result[0]?.reward).toBe(1234);
        expect(result[1]?.reward).toBeUndefined();
        expect(result[2]?.reward).toBeUndefined();
    });
});

describe('fetchExchangeData', () => {
    it('rejects empty or whitespace-only exchangeId', async () => {
        await expect(fetchExchangeData('')).rejects.toThrow('Exchange ID is required');
        await expect(fetchExchangeData('   ')).rejects.toThrow('Exchange ID is required');
    });

    it('reports exchange fetch failure without leaking raw response body', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response('internal-stack-trace-secret', { status: 502, statusText: 'Bad Gateway' }),
        );

        await expect(fetchExchangeData('partner-1')).rejects.toThrow('Failed to fetch exchange data: 502 Bad Gateway');
    });

    it('rejects non-object JSON responses', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify(['unexpected']), { status: 200 }),
        );

        await expect(fetchExchangeData('partner-1')).rejects.toThrow('Invalid exchange data response');
    });
});

describe('sendTransactionWithWagmiSigner', () => {
    it('does not mutate caller transactionRequest and rejects negative values', async () => {
        const sendTransaction = vi.fn().mockResolvedValue({ hash: '0xabc' });
        const waitForTransaction = vi.fn().mockResolvedValue({
            status: 1,
            gasUsed: 21_000n,
            gasPrice: 0n,
        });
        const signer = {
            provider: { waitForTransaction },
            sendTransaction,
        } as unknown as EthersSigner;

        const originalReq: EthersTransactionRequest = {
            to: '0x0000000000000000000000000000000000000001',
            value: '100',
        };
        const result = await sendTransactionWithWagmiSigner(signer, originalReq);

        expect(result.state).toBe(TransactionState.Sent);
        expect(result.actualFeeWei).toBe(0n);
        expect(originalReq.value).toBe('100');
        expect(sendTransaction).toHaveBeenCalledWith(expect.objectContaining({ value: 100n }));

        const negativeRes = await sendTransactionWithWagmiSigner(signer, { value: -1n });
        expect(negativeRes.state).toBe(TransactionState.Failed);
    });

    it('classifies wallet rejections as Rejected and survives null/primitive throws', async () => {
        const makeSigner = (err: unknown) =>
            ({
                provider: { waitForTransaction: vi.fn() },
                sendTransaction: vi.fn().mockRejectedValue(err),
            }) as unknown as EthersSigner;

        const rejectedEthers = await sendTransactionWithWagmiSigner(makeSigner({ code: 'ACTION_REJECTED' }), {});
        expect(rejectedEthers.state).toBe(TransactionState.Rejected);

        const rejectedEip1193 = await sendTransactionWithWagmiSigner(
            makeSigner({ info: { error: { code: 4001 } } }),
            {},
        );
        expect(rejectedEip1193.state).toBe(TransactionState.Rejected);

        const timedOut = await sendTransactionWithWagmiSigner(makeSigner({ code: 'TIMEOUT' }), {});
        expect(timedOut.state).toBe(TransactionState.Timeout);

        const nullThrown = await sendTransactionWithWagmiSigner(makeSigner(null), {});
        expect(nullThrown.state).toBe(TransactionState.Failed);
    });
});

describe('generate-sitemap helpers', () => {
    it('escapes XML special characters in sitemap URLs', () => {
        expect(escapeXml('https://tari.com/u?a=1&b=<2>"\'')).toBe('https://tari.com/u?a=1&amp;b=&lt;2&gt;&quot;&apos;');
    });

    it('ignores invalid dates and never throws RangeError in formatSitemapXml', () => {
        const fallback = new Date('2026-01-01T00:00:00.000Z');
        const newer = new Date('2026-05-01T00:00:00.000Z');
        expect(pickLatestValidDate([new Date('invalid'), newer, new Date('')], fallback)).toEqual(newer);
        expect(pickLatestValidDate([new Date('invalid')], fallback)).toEqual(fallback);
        expect(resolveRouteLastModified(new Date('invalid'), 'not-a-date', fallback)).toEqual(fallback);

        const xml = formatSitemapXml(
            [
                {
                    url: 'https://tari.com/updates/a&b<c>',
                    lastModified: new Date('invalid'),
                    changeFrequency: 'weekly',
                    priority: 0.8,
                },
            ],
            fallback,
        );
        expect(xml).toContain('<loc>https://tari.com/updates/a&amp;b&lt;c&gt;</loc>');
        expect(xml).toContain('<lastmod>2026-01-01T00:00:00.000Z</lastmod>');
    });
});
