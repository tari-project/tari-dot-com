import { NextRequest, NextResponse } from 'next/server';

const COMMUNITY_TEMPLATES_URL = process.env.COMMUNITY_TEMPLATES_URL ?? 'https://ootle-templates-esme.tari.com';
const COMMUNITY_TEMPLATES_PREFIX = '/ootle/community-templates';

const HTTP_PERMANENT_REDIRECT = 308;

const STRIPPED_PROXY_REQUEST_HEADERS = [
    'host',
    'cookie',
    'authorization',
    'proxy-authorization',
    'connection',
    'keep-alive',
    'transfer-encoding',
    'te',
    'upgrade',
];

export function matchesPathPrefix(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function proxy(request: NextRequest) {
    const { pathname: urlPath, origin } = request.nextUrl;

    if (urlPath.includes('/launchpad')) {
        const url = new URL(origin + '/downloads');
        return NextResponse.redirect(url, HTTP_PERMANENT_REDIRECT);
    }
    if (matchesPathPrefix(urlPath, '/veera')) {
        // Old collab thing that fell through and mostly had the same content as the index anyway.
        return NextResponse.redirect(origin, HTTP_PERMANENT_REDIRECT);
    }
    if (matchesPathPrefix(urlPath, '/faq')) {
        // FAQ page no longer has links to it. Everything's on the front page.
        return NextResponse.redirect(origin, HTTP_PERMANENT_REDIRECT);
    }

    // Proxy /ootle/community-templates to the external app from the Worker.
    if (matchesPathPrefix(urlPath, COMMUNITY_TEMPLATES_PREFIX)) {
        const upstreamBase = new URL(COMMUNITY_TEMPLATES_URL);
        const upstreamUrl = new URL(request.nextUrl.pathname + request.nextUrl.search, upstreamBase);

        const outboundHeaders = new Headers(request.headers);
        for (const header of STRIPPED_PROXY_REQUEST_HEADERS) {
            outboundHeaders.delete(header);
        }

        const proxyRequest = new Request(upstreamUrl.toString(), {
            method: request.method,
            headers: outboundHeaders,
            body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
            redirect: 'manual',
        });

        const upstream = await fetch(proxyRequest);
        const responseHeaders = new Headers(upstream.headers);
        responseHeaders.delete('set-cookie');

        if (upstream.status >= 300 && upstream.status < 400) {
            const location = responseHeaders.get('location');
            if (location) {
                try {
                    const resolved = new URL(location, upstreamUrl);
                    if (
                        resolved.origin === upstreamBase.origin &&
                        matchesPathPrefix(resolved.pathname, COMMUNITY_TEMPLATES_PREFIX)
                    ) {
                        const rewritten = new URL(resolved.pathname + resolved.search + resolved.hash, origin);
                        responseHeaders.set('location', rewritten.toString());
                    }
                } catch {
                    // Leave malformed upstream Location untouched rather than throwing a 500.
                }
            }
        }

        // Preserve the upstream response metadata while streaming its body.
        return new Response(upstream.body, {
            status: upstream.status,
            statusText: upstream.statusText,
            headers: responseHeaders,
        });
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/(.*)'],
};
