function handler(event) {
    const request = event.request;

    if (request.uri === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
        return {
            statusCode: 302,
            statusDescription: 'Found',
            headers: {
                location: { value: 'https://${frontend_hostname}/' },
                'cache-control': { value: 'no-store' },
                'referrer-policy': { value: 'no-referrer' }
            }
        };
    }

    const viewerHost = request.headers.host && request.headers.host.value;

    if (viewerHost) {
        request.headers['x-short-url-host'] = {
            value: viewerHost
        };
    }

    const referer = request.headers.referer && request.headers.referer.value;

    if (referer) {
        request.headers['x-short-url-referer'] = {
            value: referer
        };
    }

    return request;
}
