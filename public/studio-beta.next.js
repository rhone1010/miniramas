import { betaReady } from './free-beta.next.js';

export { betaReady };
const pending = new Map();
// Presentation metadata only; retries continue through the existing pending/request identity path.
export function isRetryableCraftFailure(error) {
    return error?.retryable === true || error instanceof TypeError || error?.message === 'runtime_config_unavailable';
}
// Keep a retry identity, not another session or artwork model. No photograph is persisted here.
export function craftBetaPortfolio(payload) {
    if (pending.has(payload.series)) return pending.get(payload.series);
    const request = (async () => {
        if (await betaReady !== true) throw Error('beta_studio_unavailable');
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
        const fingerprint = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        const key = 'liten_beta_studio_request_' + payload.series;
        let saved;
        try { saved = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (_) {}
        const id = saved?.fingerprint === fingerprint ? saved.id : crypto.randomUUID();
        sessionStorage.setItem(key, JSON.stringify({ fingerprint, id }));
        const response = await fetch('/api/v1/portfolios', {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, beta: true, requestId: id }),
        });
        const result = await response.json();
        if (!response.ok || result.beta !== true || !result.portfolioId) {
            const error = Error(result.error || 'beta_portfolio_unavailable');
            error.retryable = response.status >= 500 || response.status === 429;
            throw error;
        }
        sessionStorage.removeItem(key);
        return result;
    })().finally(() => pending.delete(payload.series));
    pending.set(payload.series, request);
    return request;
}
