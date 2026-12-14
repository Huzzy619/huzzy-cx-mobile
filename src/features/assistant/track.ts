/**
 * Product events for Ask Kora (AK03 §10): `assistant_opened` and `assistant_answer_rated`.
 *
 * The app has no product-analytics client yet (crash reporting only), so events are dropped here. Call
 * sites are in place; connecting a client is one change in this file (research/mobile/come-back-to.md).
 */
export function track(_event: string, _properties?: Record<string, unknown>) {}
