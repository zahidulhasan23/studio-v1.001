
'use server';
/**
 * @fileOverview An AI agent that suggests categories for financial transactions.
 *
 * - suggestCategory - A function that handles the AI category suggestion process.
 * - AICategorySuggestionInput - The input type for the suggestCategory function.
 * - AICategorySuggestionOutput - The return type for the suggestCategory function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AICategorySuggestionInputSchema = z.object({
  description: z
    .string()
    .describe('The description of the transaction (income, expense, or liability).'),
  transactionType: z
    .enum(['income', 'expense', 'liability'])
    .describe('The type of transaction (income, expense, or liability).'),
  availableCategories: z
    .array(z.string())
    .describe('A list of available categories for the transaction.'),
});
export type AICategorySuggestionInput = z.infer<
  typeof AICategorySuggestionInputSchema
>;

const AICategorySuggestionOutputSchema = z.object({
  suggestedCategory: z
    .string()
    .describe(
      'The AI-suggested category for the transaction. Must be one of the available categories.'
    ),
});
export type AICategorySuggestionOutput = z.infer<
  typeof AICategorySuggestionOutputSchema
>;

export async function suggestCategory(
  input: AICategorySuggestionInput
): Promise<AICategorySuggestionOutput> {
  return aiCategorySuggestionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'aiCategorySuggestionPrompt',
  input: {schema: AICategorySuggestionInputSchema},
  output: {schema: AICategorySuggestionOutputSchema},
  prompt: `You are a financial assistant whose task is to categorize financial transactions.
Given the following transaction details, select the single most appropriate category from the list of available categories. You MUST choose a category exactly as it is listed in the 'Available Categories' section.

Transaction Type: {{{transactionType}}}
Description: {{{description}}}

Available Categories:
{{#each availableCategories}}
- {{{this}}}
{{/each}}

Provide only the suggested category name as a string for the 'suggestedCategory' field in the JSON output.`,
});

const aiCategorySuggestionFlow = ai.defineFlow(
  {
    name: 'aiCategorySuggestionFlow',
    inputSchema: AICategorySuggestionInputSchema,
    outputSchema: AICategorySuggestionOutputSchema,
  },
  async (input) => {
    const {output} = await prompt(input);
    return output!;
  }
);
