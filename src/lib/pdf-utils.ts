import jsPDF from 'jspdf';
import { HeadingLine } from '@/lib/types';
import { amiriRegularBase64 } from './fonts/amiri-regular-base64';
import { amiriBoldBase64 } from './fonts/amiri-bold-base64';
import { kalpurushRegularBase64 } from './fonts/kalpurush-regular-base64';

export const registerFonts = (doc: jsPDF) => {
  if (amiriRegularBase64) {
    doc.addFileToVFS('Amiri-Regular.ttf', amiriRegularBase64);
    doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal');
  }

  if (amiriBoldBase64) {
    doc.addFileToVFS('Amiri-Bold.ttf', amiriBoldBase64);
    doc.addFont('Amiri-Bold.ttf', 'Amiri', 'bold');
  }

  if (kalpurushRegularBase64) {
    doc.addFileToVFS('kalpurush-regular.ttf', kalpurushRegularBase64);
    doc.addFont('kalpurush-regular.ttf', 'Kalpurush', 'normal');
  }
};

export const drawReportHeading = (doc: jsPDF, lines: HeadingLine[], startY: number = 15, orientation: 'portrait' | 'landscape' = 'portrait'): number => {
  let currentY = startY;
  const pageWidth = doc.internal.pageSize.getWidth();

  const denseLines = Array.isArray(lines) ? lines.filter(Boolean) : [];

  denseLines.forEach((line) => {
    if (!line || !line.text || !line.text.trim()) return;

    const font = line.isArabic ? 'Amiri' : 'Times';
    const fontWeight = line.isBold ? 'bold' : 'normal';

    try {
      doc.setFont(font, fontWeight);
      doc.setFontSize(line.fontSize);
      doc.text(line.text, pageWidth / 2, currentY, { align: 'center' });

      currentY += line.fontSize + line.spacing;
    } catch (error) {
      console.error('jsPDF Error during text rendering:', {
        line: line,
        font: font,
        fontWeight: fontWeight,
        error: error,
      });
    }
  });

  return currentY + 10;
};
