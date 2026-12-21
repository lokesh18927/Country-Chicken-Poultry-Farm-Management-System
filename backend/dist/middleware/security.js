export function securityHeadersMiddleware(_req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '0');
    next();
}
export function corsMiddleware(allowedOrigins) {
    const allowAll = allowedOrigins.includes('*');
    const originSet = new Set(allowedOrigins);
    return (req, res, next) => {
        const requestOrigin = req.header('origin');
        if (requestOrigin && (allowAll || originSet.has(requestOrigin))) {
            res.setHeader('Access-Control-Allow-Origin', allowAll ? '*' : requestOrigin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id');
        }
        if (req.method === 'OPTIONS') {
            res.status(204).end();
            return;
        }
        next();
    };
}
//# sourceMappingURL=security.js.map