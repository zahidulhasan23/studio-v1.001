import { NextResponse } from 'next/server';

// This API route was for ImageKit authentication, which has been temporarily
// disabled due to a library incompatibility.

export async function GET(request: Request) {
  return NextResponse.json(
    {
      error: 'Temporarily Unavailable',
      message:
        'The file upload feature is currently disabled. This endpoint will be re-activated when the feature is restored.',
    },
    { status: 503 } // Service Unavailable
  );
}
