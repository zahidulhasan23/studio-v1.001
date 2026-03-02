import jsPDF from 'jspdf';
import { HeadingLine } from '@/lib/types';
import { amiriRegularBase64 } from './fonts/amiri-regular-base64';
import { amiriBoldBase64 } from './fonts/amiri-bold-base64';
import { timesNewRomanBase64 } from './fonts/times-new-roman-base64';

export const registerFonts = (doc: jsPDF) => {
  // Register Times New Roman
  if (timesNewRomanBase64) {
    doc.addFileToVFS('Times-New-Roman.ttf', timesNewRomanBase64);
    doc.addFont('Times-New-Roman.ttf', 'Times New Roman', 'normal');
    doc.addFont('Times-New-Roman.ttf', 'Times New Roman', 'bold');
  }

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
};

export const drawReportHeading = (doc: jsPDF, lines: HeadingLine[], startY: number = 15): number => {
  let currentY = startY;
  const pageWidth = doc.internal.pageSize.getWidth();

  lines.forEach((line) => {
    if (!line || !line.text.trim()) return;

    // Font family logic
    const font = line.isArabic ? 'Amiri' : 'Times New Roman';
    const fontWeight = line.isBold ? 'bold' : 'normal';

    doc.setFont(font, fontWeight);
    doc.setFontSize(line.fontSize);

    // Render text
    doc.text(line.text, pageWidth / 2, currentY, { align: 'center' });

    // Spacing for next line
    currentY += (line.fontSize * 0.3527) + line.spacing; // convert pt to mm then add spacing
  });

  return currentY;
};
