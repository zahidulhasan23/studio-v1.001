// @ts-nocheck
'use server';

import { suggestCategory as aiSuggestCategory, AICategorySuggestionInput } from '@/ai/flows/ai-category-suggestion-flow';
import { financialReportInsight as aiFinancialReportInsight, FinancialReportInsightInput } from '@/ai/flows/financial-report-insight-flow';

export async function suggestCategory(input: AICategorySuggestionInput) {
  try {
    const result = await aiSuggestCategory(input);
    return { success: true, data: result };
  } catch (error) {
    console.error('AI category suggestion failed:', error);
    return { success: false, error: 'Failed to get AI suggestion.' };
  }
}

export async function generateFinancialInsight(input: FinancialReportInsightInput) {
  try {
    const result = await aiFinancialReportInsight(input);
    return { success: true, data: result };
  } catch (error) {
    console.error('AI financial insight failed:', error);
    return { success: false, error: 'Failed to generate financial insight.' };
  }
}
