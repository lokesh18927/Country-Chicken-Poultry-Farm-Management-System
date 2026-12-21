export function buildMeta(req) {
    return {
        requestId: req.requestId ?? 'unknown',
        timestamp: new Date().toISOString(),
    };
}
export function sendSuccess(req, res, data, statusCode = 200) {
    return res.status(statusCode).json({
        success: true,
        data,
        meta: buildMeta(req),
    });
}
export function sendError(req, res, options) {
    return res.status(options.statusCode).json({
        success: false,
        error: {
            code: options.code,
            message: options.message,
            details: options.details ?? null,
        },
        meta: buildMeta(req),
    });
}
//# sourceMappingURL=response.js.map