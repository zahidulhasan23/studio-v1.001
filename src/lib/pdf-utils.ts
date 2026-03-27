import jsPDF from 'jspdf';
import { HeadingLine } from '@/lib/types';
import { amiriRegularBase64 } from './fonts/amiri-regular-base64';
import { amiriBoldBase64 } from './fonts/amiri-bold-base64';
import { notoSansBengaliRegularBase64 } from './fonts/noto-sans-bengali-regular-base64';
import { notoSansBengaliBoldBase64 } from './fonts/noto-sans-bengali-bold-base64';

// The problematic import for the custom Times New Roman font has been completely removed.
// import { timesNewRomanBase64 } from './fonts/times-new-roman-base64';

export const registerFonts = (doc: jsPDF) => {
  // Register Amiri Regular
  if (amiriRegularBase64) {
    doc.addFileToVFS('Amiri-Regular.ttf', amiriRegularBase64);
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal');
  }

  // Register Amiri Bold
  if (amiriBoldBase64) {
    doc.addFileToVFS('Amiri-Bold.ttf', amiriBoldBase64);
    doc.addFont('Amiri-Bold.ttf', 'Amiri', 'bold');
  }

  // Register Noto Sans Bengali Regular
  if (notoSansBengaliRegularBase64) {
    doc.addFileToVFS('NotoSansBengali-Regular.ttf', notoSansBengaliRegularBase64);
    doc.addFont('NotoSansBengali-Regular.ttf', 'Bangla', 'normal');
  }

  // Register Noto Sans Bengali Bold
  if (notoSansBengaliBoldBase64) {
    doc.addFileToVFS('NotoSansBengali-Bold.ttf', notoSansBengaliBoldBase64);
    doc.addFont('NotoSansBengali-Bold.ttf', 'Bangla', 'bold');
  }
};

export const drawReportHeading = (doc: jsPDF, lines: HeadingLine[], startY: number = 15): number => {
  let currentY = startY;
  const pageWidth = doc.internal.pageSize.getWidth();

  const denseLines = Array.isArray(lines) ? lines.filter(Boolean) : [];

denseLines.forEach((line) => {
    if (!line || !line.text || !line.text.trim()) return;

    // Use 'Amiri' for Arabic text, 'Bangla' for Bangla, and the jsPDF built-in 'Times' font for everything else.
    const font = line.isArabic ? 'Amiri' : (line.isBangla ? 'Bangla' : 'Times');
    
    // The built-in 'Times' font supports 'bold', and we assume the Amiri bold font is correctly provided.
    const fontWeight = line.isBold ? 'bold' : 'normal';

    try {
      doc.setFont(font, fontWeight);
      doc.setFontSize(line.fontSize);

      doc.text(line.text, pageWidth / 2, currentY, { align: 'center' });

      currentY += (line.fontSize * 0.3527) + line.spacing; // convert pt to mm then add spacing
    } catch (error) {
      console.error('jsPDF Error during text rendering:', {
        line: line,
        font: font,
        fontWeight: fontWeight,
        error: error,
      });
      // To prevent crashing the entire PDF generation, we can skip this line
      // and continue with the next ones.
    }
  });

  return currentY;
};
