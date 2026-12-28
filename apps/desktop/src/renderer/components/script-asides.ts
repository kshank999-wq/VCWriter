import { createContext, type ReactNode } from 'react';

/**
 * Things drawn beside a script's lines that are not lines: the adaptation's
 * inner-life notes and the Must show items planned for a scene (the
 * adaptation spec, Phase 2). Only the editor reads this, so nothing here is
 * ever printed, paginated or exported.
 */
export type ScriptAsides = (elementId: string) => { before?: ReactNode; after?: ReactNode } | null;

export const ScriptAsidesContext = createContext<ScriptAsides | null>(null);

/**
 * Stretches of a paragraph to mark in a colour (from Ken: in the Adaptation
 * page *anything that you bring over needs to remain highlighted*, dialogue
 * one colour, action another). Drawn under the words in the editor only.
 */
export type TextHighlight = { start: number; end: number; kind: string };
export type TextHighlights = (elementId: string) => readonly TextHighlight[] | null;
export const TextHighlightsContext = createContext<TextHighlights | null>(null);
