// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

function callProxy(path: string) {
    return proxy(new NextRequest(new URL(path, 'https://tari.com')));
}

describe('proxy redirects', () => {
    it('permanently redirects /faq to the front page', async () => {
        const res = await callProxy('/faq');

        expect(res.status).toBe(308);
        expect(res.headers.get('location')).toBe('https://tari.com/');
    });

    it('permanently redirects /faq sub-paths to the front page', async () => {
        const res = await callProxy('/faq/anything');

        expect(res.status).toBe(308);
        expect(res.headers.get('location')).toBe('https://tari.com/');
    });

    it('does not redirect paths that only contain the faq string', async () => {
        const res = await callProxy('/lessons/faq');

        expect(res.headers.get('location')).toBeNull();
    });

    it('permanently redirects /launchpad to /downloads', async () => {
        const res = await callProxy('/launchpad');

        expect(res.status).toBe(308);
        expect(res.headers.get('location')).toBe('https://tari.com/downloads');
    });
});
