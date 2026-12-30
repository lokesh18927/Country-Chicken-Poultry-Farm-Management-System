export function securityHeadersMiddleware(_req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-XSS-Protection', '0');
    next();
}
export function corsMiddleware(allowedOrigins) {
    const allowAll = allowedOrigins.includes('*');
    const originSet = new Set(allowedOrigins.filter((origin) => origin !== '*'));
    return (req, res, next) => {
        const requestOrigin = req.header('origin');
        const isExplicitlyAllowed = Boolean(requestOrigin && originSet.has(requestOrigin));
        if (requestOrigin && isExplicitlyAllowed) {
            res.setHeader('Access-Control-Allow-Origin', requestOrigin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Credentials', 'true');
            res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id,X-Tenant-Id');
            res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id,Retry-After');
        }
        else if (requestOrigin && allowAll) {
            // Never combine wildcard origin reflection with Allow-Credentials: true.
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id,X-Tenant-Id');
            res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id,Retry-After');
        }
        if (req.method === 'OPTIONS') {
            res.status(204).end();
            return;
        }
        next();
    };
}
//# sourceMappingURL=security.js.map