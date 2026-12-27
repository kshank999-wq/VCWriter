import { createContext, type ReactNode } from 'react';

/**
 * Things drawn beside a script's lines that are not lines: the adaptation's
 * inner-life notes and the Must show items planned for a scene (the
 * adaptation spec, Phase 2). Only the editor reads this, so nothing here is
 * ever printed, paginated or exported.
 */
export type ScriptAsides = (elementId: string) => { before?: ReactNode; after?: ReactNode } | null;

export const ScriptAsidesContext = createContext<ScriptAsides | null>(null);
