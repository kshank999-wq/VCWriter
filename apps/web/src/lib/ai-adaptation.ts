import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { AI_PARTS, guardSuggestions, type AdaptationPartsInput } from '@vcwriter/domain';
import { DEEP_CHECK_MODEL, costOf, type DeepCheckUsage } from '@/lib/deep-check';

/**
 * **AI assist for the adaptation** (the adaptation spec, Phase 5). A reading
 * that names the parts of a chapter's prose, as labels for the writer to
 * approve. Same model and same rates as the AI check (addendum 47), paid for
 * in edit credits.
 *
 * **It cannot write.** The answer's only fields are a paragraph id, a quote
 * and one of six part names; a quote not found word for word in its paragraph
 * is dropped by `guardSuggestions` before anything is returned.
 */

const SYSTEM = `You help a novelist adapt their own novel into a screenplay. You read paragraphs of their novel and identify parts of the prose, so the writer can label them. You never write, rewrite, shorten, summarise, or suggest anything.

For each paragraph, quote exact stretches of its text (copied character for character, punctuation included) and name what each one is:
- description: what a camera could see of a place, a person or a thing
- action: something a character physically does that could be filmed
- thought: what a character thinks, feels, remembers or wants, inside their head
- backstory: what happened before, told rather than shown
- setting: where and when the scene takes place (a place that could head a scene)
- introduction: the passage that first introduces a character (give their name as the novel does)

Leave out dialogue in quotation marks: the writer labels that separately. Quote only words that are in the paragraph; never change a word. It is fine to label nothing in a paragraph.`;

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    parts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          paragraph: { type: 'string', description: 'The id of the paragraph the quote is from.' },
          quote: { type: 'string', description: 'Exact words from that paragraph, copied character for character.' },
          part: { type: 'string', enum: [...AI_PARTS] },
          character: { type: ['string', 'null'], description: 'For an introduction, who is introduced; else null.' },
        },
        required: ['paragraph', 'quote', 'part', 'character'],
        additionalProperties: false,
      },
    },
  },
  required: ['parts'],
  additionalProperties: false,
} as const;

const responseSchema = z.object({
  parts: z.array(z.object({ paragraph: z.string(), quote: z.string(), part: z.string(), character: z.string().nullable().optional() })),
});

export class AdaptationPartsError extends Error {}

export const runAdaptationParts = async (input: AdaptationPartsInput, client = new Anthropic()) => {
  const passage = input.paragraphs.map((one) => `[${one.id}]\n${one.text}`).join('\n\n');
  const cast = input.characters.length > 0 ? `The novel's characters: ${input.characters.join(', ')}.\n\n` : '';
  const response = await client.messages
    .stream({
      model: DEEP_CHECK_MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: 'user', content: `${cast}Paragraphs, each after its id in brackets:\n\n${passage}` }],
    })
    .finalMessage();
  if (response.stop_reason === 'refusal') throw new AdaptationPartsError('The reading was declined for this chapter.');
  if (response.stop_reason === 'max_tokens') throw new AdaptationPartsError('The reading ran long and was cut off. Try a shorter chapter.');
  const text = response.content.find((block) => block.type === 'text');
  if (!text || text.type !== 'text') throw new AdaptationPartsError('The reading came back empty.');
  let parsed: z.infer<typeof responseSchema>;
  try {
    parsed = responseSchema.parse(JSON.parse(text.text));
  } catch {
    throw new AdaptationPartsError('The reading came back in an unreadable shape.');
  }
  const guarded = guardSuggestions(
    input.paragraphs,
    parsed.parts.map((one) => ({ elementId: one.paragraph, quote: one.quote, part: one.part, character: one.character ?? null })),
  );
  const usage: DeepCheckUsage = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
  };
  return {
    suggestions: guarded.kept.map((one) => ({ elementId: one.elementId, quote: one.quote, part: one.part, character: one.character })),
    dropped: guarded.dropped,
    usage,
    costDollars: costOf(usage),
  };
};
