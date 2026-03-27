import { amiriBoldBase64 } from './amiri-bold-base64';
import { amiriRegularBase64 } from './amiri-regular-base64';
import { notoSansBengaliRegularBase64 } from './noto-sans-bengali-regular-base64';
import { notoSansBengaliBoldBase64 } from './noto-sans-bengali-bold-base64';

export const fonts = {
  Amiri: {
    normal: amiriRegularBase64,
    bold: amiriBoldBase64,
  },
  'Times New Roman': {
    normal: amiriRegularBase64, 
    bold: amiriBoldBase64,
  },
  Bangla: {
    normal: notoSansBengaliRegularBase64,
    bold: notoSansBengaliBoldBase64,
  },
};