export const GRADES = [8, 9, 10, 11, 12] as const;
export const TERMS = [1, 2, 3, 4] as const;

export type Subject = {
  id: string;
  name: string;
  emoji: string;
  blurb: string;
  // grades it's typically offered
  grades: number[];
};

export const SUBJECTS: Subject[] = [
  { id: "mathematics", name: "Mathematics", emoji: "📐", blurb: "Algebra, geometry, functions", grades: [8, 9, 10, 11, 12] },
  { id: "physical-sciences", name: "Physical Sciences", emoji: "⚛️", blurb: "Physics & chemistry", grades: [10, 11, 12] },
  { id: "life-sciences", name: "Life Sciences", emoji: "🧬", blurb: "Biology & ecosystems", grades: [10, 11, 12] },
  { id: "english-home-language", name: "English HL", emoji: "📚", blurb: "Comprehension & language", grades: [8, 9, 10, 11, 12] },
  { id: "accounting", name: "Accounting", emoji: "💼", blurb: "Ledgers & financials", grades: [10, 11, 12] },
  { id: "geography", name: "Geography", emoji: "🌍", blurb: "Earth, climate & maps", grades: [8, 9, 10, 11, 12] },
  { id: "history", name: "History", emoji: "🏛️", blurb: "SA & world history", grades: [8, 9, 10, 11, 12] },
  { id: "mathematical-literacy", name: "Maths Literacy", emoji: "🧮", blurb: "Practical maths", grades: [10, 11, 12] },
  { id: "business-studies", name: "Business Studies", emoji: "📈", blurb: "Enterprise & management", grades: [10, 11, 12] },
  { id: "economics", name: "Economics", emoji: "💹", blurb: "Markets & macro", grades: [10, 11, 12] },
  { id: "natural-sciences", name: "Natural Sciences", emoji: "🔬", blurb: "Senior phase science", grades: [8, 9] },
  { id: "ems", name: "EMS", emoji: "📊", blurb: "Econ & Management Sciences", grades: [8, 9] },
];

export function getSubject(id: string) {
  return SUBJECTS.find((s) => s.id === id);
}

export const QUESTIONS_PER_QUIZ = 10;
export const FREE_ATTEMPTS_PER_SUBJECT = 1;
