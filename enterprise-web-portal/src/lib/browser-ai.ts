/**
 * Compatibility entry point for the former on-device neural model.
 *
 * The MLP, its localStorage training loop, and its hard-coded accuracy priors
 * were removed. All insights now come from deterministic rules in ./insights.
 */
export * from './insights';
