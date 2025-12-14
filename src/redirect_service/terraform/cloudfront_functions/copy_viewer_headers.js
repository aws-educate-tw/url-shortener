function handler(event) {
    const request = event.request;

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