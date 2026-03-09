// @ts-nocheck
'use server';

import { suggestCategory as aiSuggestCategory, AICategorySuggestionInput } from '@/ai/flows/ai-category-suggestion-flow';
import { financialReportInsight as aiFinancialReportInsight, FinancialReportInsightInput } from '@/ai/flows/financial-report-insight-flow';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp } from '@/firebase';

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

/**
 * A server action to call the 'setUserRole' Cloud Function.
 * This is the final step to grant the necessary permissions to your user.
 */
export async function setUserRole(uid: string, orgId: string, role: string) {
  try {
    console.log(`Calling setUserRole with: uid=${uid}, orgId=${orgId}, role=${role}`);
    const functions = getFunctions(firebaseApp);
    const setUserRoleCallable = httpsCallable(functions, 'setUserRole');
    const result = await setUserRoleCallable({ uid, orgId, role });
    console.log('Cloud function called successfully, result:', result.data);
    return { success: true, data: result.data };
  } catch (error) {
    console.error('Failed to set user role:', error);
    return { success: false, error: 'Failed to set user role.' };
  }
}
