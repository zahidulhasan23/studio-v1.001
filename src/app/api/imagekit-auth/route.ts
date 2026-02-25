import { NextResponse } from 'next/server';
import ImageKit from 'imagekit';

// IMPORTANT: Create a .env.local file in your project's root directory
// and add your ImageKit credentials.
// You can find them in your ImageKit dashboard: https://imagekit.io/dashboard/developer/api-keys
//
// .env.local
// NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY=your_public_key
// IMAGEKIT_PRIVATE_KEY=your_private_key
// NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=your_url_endpoint

const imagekit = new ImageKit({
  publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY!,
  urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!,
});

export async function GET(request: Request) {
  try {
    const authenticationParameters = imagekit.getAuthenticationParameters();
    return NextResponse.json(authenticationParameters);
  } catch (error) {
    console.error('ImageKit authentication error:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return NextResponse.json(
      { error: 'Failed to authenticate with ImageKit.', details: errorMessage },
      { status: 500 }
    );
  }
}
