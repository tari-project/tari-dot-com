// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { matchesPathPrefix, proxy } from './proxy';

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

describe('matchesPathPrefix', () => {
    it('matches exact prefix or slash-delimited subpaths only', () => {
        expect(matchesPathPrefix('/ootle/community-templates', '/ootle/community-templates')).toBe(true);
        expect(matchesPathPrefix('/ootle/community-templates/api/templates', '/ootle/community-templates')).toBe(true);
        expect(matchesPathPrefix('/ootle/community-templates-evil', '/ootle/community-templates')).toBe(false);
        expect(matchesPathPrefix('/veera', '/veera')).toBe(true);
        expect(matchesPathPrefix('/veera/promo', '/veera')).toBe(true);
        expect(matchesPathPrefix('/veerax', '/veera')).toBe(false);
    });
});

describe('proxy boundary and header hardening', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('does not proxy lookalike /ootle/community-templates-* paths or redirect /veera* lookalikes', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');

        const lookalikeTemplate = new NextRequest('https://tari.com/ootle/community-templates-other');
        const res1 = await proxy(lookalikeTemplate);
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(res1.headers.get('x-middleware-next')).toBe('1');

        const lookalikeVeera = new NextRequest('https://tari.com/veerax');
        const res2 = await proxy(lookalikeVeera);
        expect(res2.status).toBe(200);
        expect(res2.headers.get('x-middleware-next')).toBe('1');
    });

    it('strips Host, Cookie, and Authorization on outbound proxy requests and strips upstream Set-Cookie', async () => {
        let capturedRequest: Request | undefined;
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
            capturedRequest = input as Request;
            return new Response('{"ok":true}', {
                status: 200,
                headers: {
                    'content-type': 'application/json',
                    'set-cookie': 'session=attacker; Path=/; Secure',
                },
            });
        });

        const req = new NextRequest('https://tari.com/ootle/community-templates/api/search?q=vault', {
            headers: {
                host: 'tari.com',
                cookie: 'tari_session=secret',
                authorization: 'Bearer secret-token',
                accept: 'application/json',
            },
        });

        const res = await proxy(req);
        expect(capturedRequest).toBeDefined();
        expect(capturedRequest?.url).toBe(
            'https://ootle-templates-esme.tari.com/ootle/community-templates/api/search?q=vault',
        );
        expect(capturedRequest?.redirect).toBe('manual');
        expect(capturedRequest?.headers.get('host')).toBeNull();
        expect(capturedRequest?.headers.get('cookie')).toBeNull();
        expect(capturedRequest?.headers.get('authorization')).toBeNull();
        expect(capturedRequest?.headers.get('accept')).toBe('application/json');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(await res.text()).toBe('{"ok":true}');
    });

    it('does not follow upstream redirects and rewrites same-upstream prefix redirects back to request origin', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(null, {
                status: 308,
                headers: {
                    location: 'https://ootle-templates-esme.tari.com/ootle/community-templates/?tab=featured',
                },
            }),
        );

        const resSameUpstream = await proxy(new NextRequest('https://tari.com/ootle/community-templates'));
        expect(resSameUpstream.status).toBe(308);
        expect(resSameUpstream.headers.get('location')).toBe(
            'https://tari.com/ootle/community-templates/?tab=featured',
        );

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(null, {
                status: 302,
                headers: {
                    location: 'https://evil.example/phish',
                },
            }),
        );

        const resExternal = await proxy(new NextRequest('https://tari.com/ootle/community-templates/out'));
        expect(resExternal.status).toBe(302);
        expect(resExternal.headers.get('location')).toBe('https://evil.example/phish');
    });
});
