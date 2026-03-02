'use client';

import { useState } from 'react';
import { doc, setDoc, getFirestore } from 'firebase/firestore';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';

export default function DebugPage() {
  const { user } = useUser();
  const [log, setLog] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const runTest = async () => {
    setLog([]);
    setIsLoading(true);

    const addLog = (message: string) => {
        console.log(message);
        setLog(prev => [...prev, message]);
    };

    if (!user) {
      addLog('Error: User is not authenticated or auth state is loading.');
      setIsLoading(false);
      return;
    }

    addLog(`Authenticated user: ${user.email} (UID: ${user.uid})`);

    try {
      addLog('Attempting to get Firestore instance...');
      const firestore = getFirestore();
      addLog('Firestore instance acquired.');

      const testDocRef = doc(firestore, 'debug', user.uid);
      addLog(`Created document reference: debug/${user.uid}`);

      const dataToWrite = {
        email: user.email,
        timestamp: new Date().toISOString(),
        message: 'This is a test write.',
      };
      addLog(`Data to write: ${JSON.stringify(dataToWrite)}`);
      
      addLog('Executing setDoc...');
      await setDoc(testDocRef, dataToWrite);
      addLog('SUCCESS: setDoc operation completed without error.');

    } catch (error: any) {
      addLog(`----------------------------------------`);
      addLog(`----------- CATCH BLOCK HIT ------------`);
      addLog(`----------------------------------------`);
      addLog(`ERROR: The operation failed.`);
      addLog(`Error message: ${error.message}`);
      addLog(`Error code: ${error.code}`);
      addLog(`Error stack: ${error.stack}`);
    } finally {
        addLog('Test finished.');
        setIsLoading(false);
    }
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Firestore Write Test</h1>
      <p className="mb-4">
        This page runs a simple test to write a single document to the `debug` collection in Firestore. This helps diagnose if there are fundamental connection or permission issues.
        Please open your browser's developer console (F12), click the "Run Test" button, and copy/paste the output that appears both on this page and in the console.
      </p>
      <Button onClick={runTest} disabled={isLoading}>
        {isLoading ? 'Running...' : 'Run Test'}
      </Button>
      <pre className="mt-4 p-4 bg-gray-100 dark:bg-gray-900 rounded-md overflow-x-auto">
        {log.join('\n')}
      </pre>
    </div>
  );
}