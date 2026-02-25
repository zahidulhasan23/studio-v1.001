'use server';
/**
 * @fileOverview This file implements a Genkit flow for providing AI-generated insights and summaries based on natural language financial queries.
 *
 * - financialReportInsight - A function that handles the financial report insight process.
 * - FinancialReportInsightInput - The input type for the financialReportInsight function.
 * - FinancialReportInsightOutput - The return type for the financialReportInsight function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const FinancialReportInsightInputSchema = z.object({
  question: z.string().describe('The natural language question about financial data or reports.'),
});
export type FinancialReportInsightInput = z.infer<typeof FinancialReportInsightInputSchema>;

const FinancialReportInsightOutputSchema = z.object({
  analysis: z
    .string()
    .describe('An AI-generated summary or analysis based on the financial question.'),
});
export type FinancialReportInsightOutput = z.infer<typeof FinancialReportInsightOutputSchema>;

export async function financialReportInsight(
  input: FinancialReportInsightInput
): Promise<FinancialReportInsightOutput> {
  return financialReportInsightFlow(input);
}

const prompt = ai.definePrompt({
  name: 'financialReportInsightPrompt',
  input: {schema: FinancialReportInsightInputSchema},
  output: {schema: FinancialReportInsightOutputSchema},
  prompt: `You are an expert financial analyst. Your task is to provide a comprehensive and insightful summary or analysis based on the user's question about their financial data.

Simulate a detailed analysis based on the type of question asked, considering typical financial scenarios and reporting.

Question: {{{question}}}

Provide a clear and concise analysis in the 'analysis' field of the JSON output.`,
});

const financialReportInsightFlow = ai.defineFlow(
  {
    name: 'financialReportInsightFlow',
    inputSchema: FinancialReportInsightInputSchema,
    outputSchema: FinancialReportInsightOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
