import pdfMake from 'pdfmake/build/pdfmake';
import { HeadingLine } from '@/lib/types';
import { amiriRegularBase64 } from './fonts/amiri-regular-base64';
import { amiriBoldBase64 } from './fonts/amiri-bold-base64';
import { notoSansBengaliRegularBase64 } from './fonts/noto-sans-bengali-regular-base64';
import { notoSansBengaliBoldBase64 } from './fonts/noto-sans-bengali-bold-base64';

// Initialize the virtual file system for pdfMake.
// We are now managing all fonts manually and not using vfs_fonts.
pdfMake.vfs = {};

// Configure fonts for pdfmake, using Amiri for English and Bangla for Bengali.
pdfMake.fonts = {
    Amiri: {
        normal: 'Amiri-Regular.ttf',
        bold: 'Amiri-Bold.ttf',
        italics: 'Amiri-Regular.ttf', // Fallback for italic
        bolditalics: 'Amiri-Bold.ttf'   // Fallback for bold-italic
    },
    Bangla: {
        normal: 'NotoSansBengali-Regular.ttf',
        bold: 'NotoSansBengali-Bold.ttf',
        italics: 'NotoSansBengali-Regular.ttf', // Fallback for italic
        bolditalics: 'NotoSansBengali-Bold.ttf'   // Fallback for bold-italic
    }
};

// Add base64 font data to the virtual file system
if (amiriRegularBase64) pdfMake.vfs['Amiri-Regular.ttf'] = amiriRegularBase64;
if (amiriBoldBase64) pdfMake.vfs['Amiri-Bold.ttf'] = amiriBoldBase64;
if (notoSansBengaliRegularBase64) pdfMake.vfs['NotoSansBengali-Regular.ttf'] = notoSansBengaliRegularBase64;
if (notoSansBengaliBoldBase64) pdfMake.vfs['NotoSansBengali-Bold.ttf'] = notoSansBengaliBoldBase64;


export const createReportHeader = (lines: HeadingLine[], orgName: string): object[] => {
  if (lines && lines.length > 0) {
    const denseLines = Array.isArray(lines) ? lines.filter(Boolean) : [];
    return denseLines.map(line => {
      // Use Amiri as the default font for English text
      const font = line.isArabic ? 'Amiri' : (line.isBangla ? 'Bangla' : 'Amiri');
      return {
        text: line.text,
        font,
        fontSize: line.fontSize,
        bold: line.isBold || false,
        alignment: 'center',
        margin: [0, 0, 0, line.spacing || 0],
      };
    });
  }
  // Fallback header
  return [{ text: orgName, style: 'header', font: 'Amiri' }];
};

// The PDF generation function is now synchronous as we are not loading anything dynamically.
export const generatePdf = (docDefinition: object) => {
    pdfMake.createPdf(docDefinition).open();
};

// Helper to style Bangla text in tables.
export const styleBangla = (text: string) => {
    const banglaRegex = /[\u0980-\u09FF]/;
    if (banglaRegex.test(text)) {
        return { text, font: 'Bangla' };
    }
    return text; // Will use the default font (Amiri)
};
