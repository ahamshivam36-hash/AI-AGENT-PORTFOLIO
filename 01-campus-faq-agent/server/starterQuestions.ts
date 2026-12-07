import type { DocumentSummary, StarterQuestion } from '../shared/types.js';

interface KnownStarterTemplate {
  docCode: string;
  label: string;
  question: string;
}

const KNOWN_TEMPLATES: KnownStarterTemplate[] = [
  {
    docCode: 'ATT',
    label: 'Attendance & Condonation',
    question:
      'What is the minimum attendance required for exams, and when is medical condonation\u00A0allowed?',
  },
  {
    docCode: 'FEE',
    label: 'Tuition & Refunds',
    question:
      'What is the KCET vs COMEDK B.Tech CSE tuition fee, and how do withdrawal refunds\u00A0work?',
  },
  {
    docCode: 'EXM',
    label: 'Passing & Re-evaluation',
    question: 'How are CIE and ESE marks split, and how much does formal re-evaluation cost per course?',
  },
  {
    docCode: 'HST',
    label: 'Hostel Curfew & Mess',
    question: 'What are the hostel gate curfew timings on weekdays and weekends, and when do I get a mess rebate?',
  },
  {
    docCode: 'LIB',
    label: 'Library Borrowing',
    question: 'How many books can a B.Tech student borrow from the library and what is the overdue fine per day?',
  },
  {
    docCode: 'ADM',
    label: 'Admissions & Lateral Entry',
    question: 'What entrance exams and aggregate percentage are required for B.Tech CSE admission or lateral entry?',
  },
  {
    docCode: 'TTB',
    label: 'Timetable & Labs',
    question: 'Where are the CSE labs located, what are the lab batch roll ranges, and when is the elective add/drop window?',
  },
];

export function buildStarterQuestions(documents: DocumentSummary[]): StarterQuestion[] {
  if (documents.length === 0) return [];

  const docByCode = new Map(documents.map((doc) => [doc.docCode, doc]));
  const starters: StarterQuestion[] = [];

  for (const template of KNOWN_TEMPLATES) {
    if (docByCode.has(template.docCode)) {
      starters.push({
        id: `starter-${template.docCode.toLowerCase()}`,
        docCode: template.docCode,
        label: template.label,
        question: template.question,
        kind: 'answerable',
      });
    }
  }

  // Fallback for custom documents added outside the sample corpus
  if (starters.length === 0) {
    for (const doc of documents) {
      starters.push({
        id: `starter-${doc.docCode.toLowerCase()}`,
        docCode: doc.docCode,
        label: doc.docTitle,
        question: `What are the key rules and policies in ${doc.docTitle}?`,
        kind: 'answerable',
      });
    }
  }

  starters.push({
    id: 'starter-refusal-demo',
    docCode: 'OUT',
    label: 'Out-of-scope demo',
    question: 'Can I park an electric scooter near the main gate?',
    kind: 'out_of_scope',
  });

  return starters;
}
