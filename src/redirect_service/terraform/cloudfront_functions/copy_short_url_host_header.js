function handler(event) {
    var request = event.request;

    var viewerHost = request.headers.host && request.headers.host.value;

    if (viewerHost) {
        request.headers['x-short-url-host'] = {
            value: viewerHost
        };
    }

    return request;
}