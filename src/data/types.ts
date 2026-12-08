export type FloorId =
  | '1F'
  | '2F'
  | '3F'
  | '4F'
  | '5F'
  | '6F'
  | '7F'
  | '8F'
  | '9F'
  | '10F';

export type ContentFloorId = Exclude<FloorId, '10F'>;
export type PriorityTier = 'P0' | 'P1' | 'P2';
export type BayAngleDeg = -55 | 65 | 185;

export interface SwitchSpec {
  id: string;
  tier: PriorityTier;
  label: string;
  tailwindPrimitives: string[];
  xrayAnnotation: string;
  ruleSnippet: string;
}

export interface BaySchema {
  id: string;
  floor: ContentFloorId;
  orbitTitle: string;
  angleDeg: BayAngleDeg;
  codeIndex: string; // '01' .. '27'
  title: string;
  smellTarget: string;
  switches: [SwitchSpec, SwitchSpec, SwitchSpec];
  principles: {
    '01_cognition': string;
    '02_source': string;
    '03_boundary': string;
  };
  sculptureMorph: {
    slopState: string;
    calibratedState: string;
  };
  sanctuarySlotIndex: number; // 0 .. 26
  exportGroup: string;
}

export interface BookSchema {
  id: string;
  index: string; // '01' .. '72'
  floor: ContentFloorId;
  term: string;
  primitive: string;
  antiPattern: string;
  promptDirective: string;
  bookSource: string;
}

export interface AuditoriumMistake {
  aiMyth: string;
  directorFix: string;
}

export interface AuditoriumSchema {
  id: string; // '1F-AUD' .. '9F-AUD'
  floor: ContentFloorId;
  angleDeg: -125;
  title: string;
  coreThesis: string;
  triptychMistakes: [AuditoriumMistake, AuditoriumMistake, AuditoriumMistake];
  rebutQuiz: {
    aiClaim: string;
    options: [string, string, string];
    correctIndex: 0 | 1 | 2;
    rationale: string;
  };
}
