import type { SampleNoticePair } from './types.ts';

export const SAMPLE_PAIRS: SampleNoticePair[] = [
  {
    id: 'sample-correction',
    label: 'Abbreviated correction',
    subtitle: 'Lab room move with unchanged rows preserved',
    description:
      'Demonstrates a targeted correction notice: Lab A changes to Lab B while Friday 10:00 stays unchanged and unmentioned rows from Notice A are preserved instead of falsely flagged as deleted.',
    suggestedLookup: 'Group 3',
    noticeA: {
      sourceName: 'CS-Lab-Timetable-v1.txt (fictional)',
      pageCount: 1,
      text: `Group 2 Python Lab, Friday 10:00, Lab A.
Group 1 lab Tuesday 11:00, Lab C.
Assignment deadline 15 January.`,
    },
    noticeB: {
      sourceName: 'CS-Lab-Correction-v2.txt (fictional)',
      pageCount: 1,
      text: 'Correction: Friday Group 2 Python Lab moves to Lab B; all other details unchanged.',
    },
  },
  {
    id: 'sample-revised',
    label: 'Full revised notice',
    subtitle: 'Changed deadline, added instruction, removed session',
    description:
      'Demonstrates a complete replacement circular where a deadline extends, a lab shifts venue, a new instruction is added, and an optional workshop is removed.',
    suggestedLookup: 'CS204',
    noticeA: {
      sourceName: 'Semester-Circular-Rev1.txt (fictional)',
      pageCount: 2,
      text: `[Page 1]
Group 1 CS204 Algorithms Lab, Monday 09:00, Room 204.
Assignment deadline 15 January.
[Page 2]
Optional LaTeX Workshop, Wednesday 16:00, Seminar Room 2.
Bring printed attendance sheet to the lab.`,
    },
    noticeB: {
      sourceName: 'Semester-Circular-Rev2.txt (fictional)',
      pageCount: 2,
      text: `[Page 1]
Group 1 CS204 Algorithms Lab, Monday 09:00, Room 308.
Assignment deadline 22 January.
[Page 2]
Bring printed attendance sheet to the lab.
Bring university ID card and charged laptop for practical verification.`,
    },
  },
  {
    id: 'sample-ambiguous',
    label: 'Ambiguous duplicate',
    subtitle: 'Refuses to guess when two rows match equally',
    description:
      'Two Friday lab sessions exist in Notice A and Notice B refers only to "Friday lab" without naming a group or time. NoticeDiff flags it as Needs review.',
    suggestedLookup: 'Group 2',
    noticeA: {
      sourceName: 'Friday-Labs-v1.txt (fictional)',
      pageCount: 1,
      text: `Group 1 Chemistry Lab, Friday 10:00, Lab A.
Group 2 Chemistry Lab, Friday 14:00, Lab C.`,
    },
    noticeB: {
      sourceName: 'Friday-Lab-Note-v2.txt (fictional)',
      pageCount: 1,
      text: 'Correction: Friday lab moves to Lab B; all other details unchanged.',
    },
  },
];
