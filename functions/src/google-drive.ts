
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { google } from 'googleapis';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const oAuth2Client = new google.auth.OAuth2(
  functions.config().google.client_id,
  functions.config().google.client_secret,
  functions.config().google.redirect_uri
);

export const getGoogleDriveAuthUrl = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'You must be authenticated.');
  }

  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    state: JSON.stringify({ userId: context.auth.uid, organizationId: data.organizationId })
  });

  return { authUrl };
});

export const saveGoogleDriveCredentials = functions.https.onRequest(async (req, res) => {
  const { code, state } = req.query;
  
  if (!code || !state) {
      res.status(400).send('Missing code or state');
      return;
  }

  try {
    const { userId, organizationId } = JSON.parse(state as string);
    const { tokens } = await oAuth2Client.getToken(code as string);
    oAuth2Client.setCredentials(tokens);

    const db = admin.firestore();
    await db.collection('organizations').doc(organizationId).update({
      'googleDrive.credentials': tokens,
      'googleDrive.userId': userId
    });
    
    // You can redirect the user to a success page.
    res.send('Successfully connected to Google Drive! You can close this window.');
  } catch (error) {
    console.error('Error saving Google Drive credentials:', error);
    res.status(500).send('Error saving Google Drive credentials.');
  }
});
