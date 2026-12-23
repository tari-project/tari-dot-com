import { NextRequest, NextResponse } from 'next/server';

const COMMUNITY_TEMPLATES_URL = process.env.COMMUNITY_TEMPLATES_URL ?? 'https://ootle-templates-esme.tari.com';

const HTTP_PERMANENT_REDIRECT = 308;

export async function proxy(request: NextRequest) {
    const { pathname: urlPath, origin } = request.nextUrl;

    if (urlPath.includes('/launchpad')) {
        const url = new URL(origin + '/downloads');
        return NextResponse.redirect(url, HTTP_PERMANENT_REDIRECT);
    }
    if (urlPath.startsWith('/veera')) {
        // Old collab thing that fell through and mostly had the same content as the index anyway.
        return NextResponse.redirect(origin, HTTP_PERMANENT_REDIRECT);
    }
    if (urlPath === '/faq' || urlPath.startsWith('/faq/')) {
        // FAQ page no longer has links to it. Everything's on the front page.
        return NextResponse.redirect(origin, HTTP_PERMANENT_REDIRECT);
    }

    // Proxy /ootle/community-templates to the external app from the Worker.
    if (urlPath.startsWith('/ootle/community-templates')) {
        return NextResponse.redirect(COMMUNITY_TEMPLATES_URL, HTTP_PERMANENT_REDIRECT);
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/(.*)'],
};
