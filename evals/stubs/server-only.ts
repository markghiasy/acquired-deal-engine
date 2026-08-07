/**
 * `server-only` throws unless resolved under the "react-server" condition,
 * which vitest doesn't set. The evals run these modules in plain Node, so the
 * marker is aliased to this no-op. It still guards the real Next.js build.
 */
export {};
