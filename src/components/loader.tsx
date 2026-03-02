'use client';

import React from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';

const Loader = () => {
  return (
    <div style={{ backgroundColor: 'black', width: '100%', height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ width: '200px', height: '200px' }}>
        <DotLottieReact
          src="https://lottie.host/3fe327af-279b-475e-962e-01811e625128/G59XaBwylq.lottie"
          loop
          autoplay
        />
      </div>
    </div>
  );
};

export default Loader;
