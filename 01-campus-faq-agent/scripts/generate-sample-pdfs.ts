import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';

interface PageContent {
  title: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
  }>;
}

interface PdfSpec {
  fileName: string;
  docHeader: string;
  pages: PageContent[];
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function buildPdf(spec: PdfSpec, outputDir: string): Promise<void> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 portrait
  const pageHeight = 841.89;
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const totalPages = spec.pages.length;

  const ink = rgb(0.1, 0.14, 0.12);
  const green = rgb(0.07, 0.24, 0.18);
  const muted = rgb(0.32, 0.38, 0.35);
  const ochre = rgb(0.55, 0.35, 0.04);

  spec.pages.forEach((pageSpec, index) => {
    const page = pdf.addPage([pageWidth, pageHeight]);
    let y = pageHeight - 48;

    // Fictional banner on every page
    page.drawText(
      'FICTIONAL SAMPLE DOCUMENT - Campus FAQ Agent Student Project (Not Official Policy)',
      { x: marginX, y, size: 8.5, font: bold, color: ochre }
    );
    y -= 16;

    page.drawText(spec.docHeader, { x: marginX, y, size: 11, font: bold, color: green });
    y -= 20;

    page.drawText(pageSpec.title, { x: marginX, y, size: 16, font: bold, color: ink });
    y -= 10;

    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: 1,
      color: green,
    });
    y -= 22;

    for (const section of pageSpec.sections) {
      page.drawText(section.heading, { x: marginX, y, size: 12, font: bold, color: green });
      y -= 16;

      for (const paragraph of section.paragraphs) {
        const lines = wrapText(paragraph, regular, 10.5, contentWidth);
        for (const line of lines) {
          page.drawText(line, { x: marginX, y, size: 10.5, font: regular, color: ink });
          y -= 15;
        }
        y -= 8;
      }
      y -= 8;
    }

    page.drawLine({
      start: { x: marginX, y: 46 },
      end: { x: pageWidth - marginX, y: 46 },
      thickness: 0.5,
      color: muted,
    });
    page.drawText(`Kaveri College of Engineering - Dept. of CSE (Fictional Corpus)`, {
      x: marginX,
      y: 32,
      size: 8.5,
      font: regular,
      color: muted,
    });
    page.drawText(`Page ${index + 1} of ${totalPages}`, {
      x: pageWidth - marginX - 58,
      y: 32,
      size: 8.5,
      font: bold,
      color: muted,
    });
  });

  const bytes = await pdf.save();
  const outPath = path.join(outputDir, spec.fileName);
  await fs.writeFile(outPath, bytes);
  console.log(`Generated ${outPath} (${totalPages} pages, ${bytes.length} bytes)`);
}

const PDF_SPECS: PdfSpec[] = [
  {
    fileName: 'fee-structure-and-refunds.pdf',
    docHeader: 'KAVERI COLLEGE OF ENGINEERING - FEE & REFUND SCHEDULE (2026-27)',
    pages: [
      {
        title: '1. Annual and Semester Tuition Fees (B.Tech CSE)',
        sections: [
          {
            heading: '1.1 Tuition by Admission Quota (INR)',
            paragraphs: [
              'Tuition fees for the four-year B.Tech Computer Science & Engineering program are fixed per admission channel for the 2026-27 cohort. All amounts are stated in Indian Rupees (INR).',
              'KCET Government Quota students pay an annual tuition fee of Rs. 92,500 per year (payable as Rs. 46,250 per semester).',
              'COMEDK UGET and JEE Main All-India Quota students pay an annual tuition fee of Rs. 2,20,000 per year (payable as Rs. 1,10,000 per semester).',
            ],
          },
          {
            heading: '1.2 Additional Mandatory Academic Charges',
            paragraphs: [
              'Every incoming first-year and lateral-entry student pays a one-time refundable Academic & Laboratory Caution Deposit of Rs. 10,000 at the time of admission.',
              'Each semester carries a combined University Examination Registration and Computer Laboratory Maintenance fee of Rs. 6,500 per semester, billed alongside semester tuition.',
              'This schedule covers tuition and mandatory academic charges for the B.Tech Computer Science & Engineering program.',
            ],
          },
        ],
      },
      {
        title: '2. Payment Modes, Deadlines and Late Fee Slabs',
        sections: [
          {
            heading: '2.1 Payment Due Dates and Accepted Channels',
            paragraphs: [
              'Semester fees must be cleared on or before the 10th calendar day from the notified start of semester classes.',
              'Accepted payment methods are NEFT/RTGS transfer to the institute fee account, UPI or NetBanking via the official Kaveri Student Fee Portal, or a Demand Draft drawn in favour of "Kaveri College of Engineering" payable at Bengaluru. Cash deposits exceeding Rs. 10,000 are not accepted at the Accounts Counter.',
            ],
          },
          {
            heading: '2.2 Late Payment Fines',
            paragraphs: [
              'Payments made between Day 1 and Day 15 past the semester due date incur a late fine of Rs. 100 per calendar day.',
              'Payments delayed beyond 15 days past the due date incur a flat consolidated late penalty of Rs. 2,500 in addition to tuition dues.',
              'Students whose fees remain unpaid after 30 calendar days past the due date have their registration temporarily suspended pending written Registrar approval.',
            ],
          },
        ],
      },
      {
        title: '3. Seat Withdrawal Refunds and Merit Fee Waivers',
        sections: [
          {
            heading: '3.1 UGC-Aligned Fee Refund Schedule',
            paragraphs: [
              'When a candidate submits a formal written admission cancellation before or shortly after classes begin, tuition refunds follow five strict tiers: 100% refund minus a Rs. 1,000 processing charge if withdrawn 15 or more days before the formal start of classes; 90% refund if withdrawn less than 15 days before the start of classes; 80% refund within 15 days after the start of classes; 50% refund between Day 16 and Day 30 after the start of classes; and 0% tuition refund after 30 days.',
              'The Rs. 10,000 refundable caution deposit is always returned in full upon submitting a completed No-Dues form, processed via NEFT within 30 working days.',
            ],
          },
          {
            heading: '3.2 Semester Merit Tuition Waiver',
            paragraphs: [
              'Students ranking in the top 5% of their CSE cohort with a Semester Grade Point Average (SGPA) of 9.20 or higher and zero backlogs receive a 25% tuition waiver applied directly to the immediately following semester invoice.',
            ],
          },
        ],
      },
    ],
  },
  {
    fileName: 'hostel-and-mess-rules.pdf',
    docHeader: 'KAVERI COLLEGE OF ENGINEERING - STUDENT HOSTEL & MESS REGULATIONS',
    pages: [
      {
        title: '1. Student Hostel Allotment and Annual Charges',
        sections: [
          {
            heading: '1.1 Student Residence Blocks and Annual Fees',
            paragraphs: [
              'On-campus student accommodation is provided in Cauvery Block (women residence) and Tungabhadra Block (men residence) for enrolled B.Tech and M.Tech students only.',
              'Standard twin-sharing non-AC student room rent is Rs. 78,000 per academic year, plus a mandatory annual Mess Advance of Rs. 48,000.',
              'Single-occupancy rooms (allotted exclusively to final-year students based on availability) carry an annual rent of Rs. 1,04,000 plus the Rs. 48,000 Mess Advance.',
              'All resident students pay a one-time refundable Hostel Caution Deposit of Rs. 15,000 upon check-in.',
            ],
          },
          {
            heading: '1.2 Scope of Residence Regulations',
            paragraphs: [
              'These regulations govern student residents in Cauvery Block and Tungabhadra Block exclusively, covering room allotment, mess dining, and residence conduct.',
            ],
          },
        ],
      },
      {
        title: '2. Hostel Gate Curfew, Late Entry and Visitor Rules',
        sections: [
          {
            heading: '2.1 Curfew Timings and Late-Entry Passes',
            paragraphs: [
              'The main student hostel gate curfew is 09:30 PM from Monday through Friday, and 10:30 PM on Saturdays, Sundays, and gazetted holidays.',
              'Students needing a late-entry extension up to 11:30 PM for academic lab work, hackathons, or travel must obtain digital parent/guardian confirmation via the Kaveri Hostel App and Warden approval before 06:00 PM on the same day.',
              'Overnight outstation leave requires submitting a leave request at least 24 hours in advance with verified guardian consent.',
            ],
          },
          {
            heading: '2.2 Visitors and Quiet Hours',
            paragraphs: [
              'Parents and registered visitors may meet residents strictly inside the Ground Floor Visitor Lobby between 04:00 PM and 07:30 PM after signing the security log with valid government photo ID. Visitors are never permitted inside residential floors or rooms.',
              'Hostel quiet study hours run nightly from 10:30 PM to 06:00 AM.',
            ],
          },
        ],
      },
      {
        title: '3. Mess Timings, Rebates and Prohibited Appliances',
        sections: [
          {
            heading: '3.1 Daily Dining Schedule',
            paragraphs: [
              'Dining halls serve four daily meals: Breakfast from 07:30 AM to 09:00 AM, Lunch from 12:30 PM to 02:15 PM, Evening Snacks from 04:45 PM to 05:45 PM, and Dinner from 07:45 PM to 09:30 PM.',
            ],
          },
          {
            heading: '3.2 Mess Rebate Eligibility',
            paragraphs: [
              'A mess fee rebate of Rs. 140 per day is credited at the end of the semester only when a student takes approved continuous leave of 5 or more consecutive days and files the mess-rebate form at least 48 hours before departure.',
            ],
          },
          {
            heading: '3.3 Prohibited Appliances and Substances',
            paragraphs: [
              'To prevent electrical fires, electric kettles above 500W, induction cooktops, room heaters, immersion water rods, and electric irons without automatic thermal cutoff are strictly banned inside hostel rooms. Alcohol, tobacco, and non-prescribed intoxicants carry immediate hostel expulsion.',
            ],
          },
        ],
      },
    ],
  },
];

async function main(): Promise<void> {
  const docsDir = path.resolve(process.cwd(), 'documents');
  await fs.mkdir(docsDir, { recursive: true });
  for (const spec of PDF_SPECS) {
    await buildPdf(spec, docsDir);
  }
}

main().catch((err) => {
  console.error('Failed to generate sample PDFs:', err);
  process.exit(1);
});
