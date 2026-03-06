import { NextResponse } from 'next/server';
import ImageKit from 'imagekit';

export async function GET(request: Request) {
  const imagekit = new ImageKit({
    publicKey: "public_fCwdh24Q+3XsC//9vKRZqGnuYJY=",
    privateKey: "private_N6fYNfA0IBr45sVor0J6ROykPLg=",
    urlEndpoint: "https://ik.imagekit.io/zahidulhasan23"
  });
  
  const authenticationParameters = imagekit.getAuthenticationParameters();
  return NextResponse.json(authenticationParameters);
}
