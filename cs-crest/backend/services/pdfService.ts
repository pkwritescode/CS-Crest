import PDFDocument from 'pdfkit';
import type { PortfolioEntryItem, StudentPortfolioHeader } from '../../frontend/src/types/crest.ts';
import { ACHIEVEMENT_LEVEL_LABELS } from '../../frontend/src/domain/rules.ts';

export function buildPortfolioTranscriptPdf(
  student: StudentPortfolioHeader,
  entries: PortfolioEntryItem[],
  academicYearFilter?: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: {
        Title: `CS Crest Verified Transcript — ${student.fullName}`,
        Author: 'CS Crest',
        Subject: 'Official Co-Curricular & Academic Achievement Transcript',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 92).fill('#13294B');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('CS Crest', 50, 26);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#CBD5E1')
      .text('OFFICIAL VERIFIED STUDENT ACHIEVEMENT TRANSCRIPT', 50, 52);
    doc
      .fontSize(8.5)
      .text('cscrest.institutional.edu', doc.page.width - 180, 32, {
        width: 130,
        align: 'right',
      });
    doc.text(`Issued: ${new Date().toISOString().slice(0, 10)}`, doc.page.width - 180, 48, {
      width: 130,
      align: 'right',
    });

    // Student dossier
    doc.y = 114;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(16).text(student.fullName, 50);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#475569')
      .text(
        `Roll No: ${student.rollNumber}   |   ${student.grade} - Section ${student.section}${
          student.house ? `   |   ${student.house}` : ''
        }`,
        50,
        doc.y + 4
      );
    if (student.academicFocus) {
      doc.text(`Academic Focus: ${student.academicFocus}`, 50, doc.y + 3);
    }
    doc.text(
      `Transcript Scope: ${
        academicYearFilter ? `Academic Year ${academicYearFilter}` : 'All Academic Years'
      }   |   Verified Records: ${entries.length}`,
      50,
      doc.y + 3
    );

    doc
      .moveTo(50, doc.y + 14)
      .lineTo(doc.page.width - 50, doc.y + 14)
      .strokeColor('#CBD5E1')
      .lineWidth(1)
      .stroke();

    doc.y += 28;

    if (entries.length === 0) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(11)
        .fillColor('#64748B')
        .text('No verified achievements recorded for the selected scope.', 50);
    } else {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (doc.y > doc.page.height - 140) {
          doc.addPage();
        }

        const levelLabel =
          ACHIEVEMENT_LEVEL_LABELS[entry.achievementLevel] ?? entry.achievementLevel;

        doc
          .fillColor('#13294B')
          .font('Helvetica-Bold')
          .fontSize(11.5)
          .text(`${i + 1}. ${entry.title}`, 50);

        doc
          .fillColor('#475569')
          .font('Helvetica')
          .fontSize(9.5)
          .text(
            `${entry.categoryName}  ·  ${levelLabel}  ·  ${entry.eventDate}  ·  AY ${entry.academicYearLabel}`,
            50,
            doc.y + 2
          );

        if (entry.outcomeSummary) {
          doc
            .fillColor('#1E293B')
            .font('Helvetica')
            .fontSize(9.5)
            .text(entry.outcomeSummary, 50, doc.y + 4, {
              width: doc.page.width - 100,
            });
        }

        doc
          .fillColor('#166534')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(
            `VERIFIED PROVENANCE: ${entry.provenanceLabel} (Verifier: ${entry.verifierName}, ${entry.verificationTimestamp.slice(
              0,
              10
            )})`,
            50,
            doc.y + 4
          );

        doc
          .moveTo(50, doc.y + 10)
          .lineTo(doc.page.width - 50, doc.y + 10)
          .strokeColor('#E2E8F0')
          .lineWidth(0.75)
          .stroke();

        doc.y += 18;
      }
    }

    // Institutional integrity footer
    const footerY = doc.page.height - 56;
    doc
      .moveTo(50, footerY - 8)
      .lineTo(doc.page.width - 50, footerY - 8)
      .strokeColor('#CBD5E1')
      .lineWidth(0.75)
      .stroke();
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'This transcript contains exclusively faculty-verified and school-confirmed records from CS Crest. Unverified claims and revoked records are omitted.',
        50,
        footerY,
        { width: doc.page.width - 100 }
      );

    doc.end();
  });
}
