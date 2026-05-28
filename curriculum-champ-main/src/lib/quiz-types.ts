export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[]; // 4 options, already randomized
  correctIndex: number;
  explanation: string;
  topic?: string;
};

export type AnsweredQuestion = QuizQuestion & {
  selectedIndex: number | null;
  isCorrect: boolean;
};
