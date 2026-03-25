
import * as admin from 'firebase-admin';
import { google } from 'googleapis';
import { Readable } from 'stream';

const collectionsToBackup = [
  'income',
  'expenses',
  'donations',
  'donors',
  'salary',
  'employees',
  'studentFees',
  'students',
  'bankTransactions',
  'bankAccounts',
  'liabilities',
  'liabilityPayments',
  'ledger',
  'categories',
];

export async function createBackup(organizationId: string) {
  const firestore = admin.firestore();
  const backupData: Record<string, any[]> = {};

  for (const collectionName of collectionsToBackup) {
    const orgCollectionRef = firestore.collection(`organizations/${organizationId}/${collectionName}`);
    const querySnapshot = await orgCollectionRef.get();
    backupData[collectionName] = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  return backupData;
}

export async function uploadToGoogleDrive(credentials: any, backupData: any, organizationId: string) {
  const oAuth2Client = new google.auth.OAuth2();
  oAuth2Client.setCredentials(credentials);

  const drive = google.drive({ version: 'v3', auth: oAuth2Client });

  const backupJson = JSON.stringify(backupData, null, 2);
  const backupStream = new Readable();
  backupStream.push(backupJson);
  backupStream.push(null);
  
  const fileName = `backup-${organizationId}-${new Date().toISOString().split('T')[0]}.json`;

  const fileMetadata = {
    name: fileName,
  };
  const media = {
    mimeType: 'application/json',
    body: backupStream,
  };

  try {
    const file = await drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: 'id',
    });
    console.log('File Id:', file.data.id);
  } catch (err) {
    console.log(err);
  }
}
