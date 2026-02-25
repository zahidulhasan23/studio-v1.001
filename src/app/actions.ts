// @ts-nocheck
'use server';

import { suggestCategory as aiSuggestCategory, AICategorySuggestionInput } from '@/ai/flows/ai-category-suggestion-flow';

export async function suggestCategory(input: AICategorySuggestionInput) {
  try {
    const result = await aiSuggestCategory(input);
    return { success: true, data: result };
  } catch (error) {
    console.error('AI category suggestion failed:', error);
    return { success: false, error: 'Failed to get AI suggestion.' };
  }
}
