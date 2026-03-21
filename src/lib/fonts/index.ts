import { amiriBoldBase64 } from './amiri-bold-base64';
import { amiriRegularBase64 } from './amiri-regular-base64';
import { timesNewRomanBase64 } from './times-new-roman-base64';
import { julyRegularBase64 } from './july-regular-base64';
import { julyBoldBase64 } from './july-bold-base64';

export const fonts = {
  Amiri: {
    normal: amiriRegularBase64,
    bold: amiriBoldBase64,
  },
  'Times New Roman': {
    normal: timesNewRomanBase64,
    bold: timesNewRomanBase64, // Using the same for bold as a placeholder
  },
  Bangla: {
    normal: julyRegularBase64,
    bold: julyBoldBase64,
  },
};
