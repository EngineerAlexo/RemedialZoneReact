import { FirestoreFields } from './userModel';

export interface ChallengeQuestion {
  id: string;
  text: string;
  options: string[];
  correctOptionIndex: number;
}

export function questionFromFirestoreMap(map: Record<string, unknown>): ChallengeQuestion {
  const mapVal = map.mapValue as { fields?: FirestoreFields } | undefined;
  const fields = mapVal?.fields ?? {};
  const id = fields.id?.stringValue ? String(fields.id.stringValue) : '';
  const text = fields.text?.stringValue ? String(fields.text.stringValue) : '';
  const rawIdx = fields.correctOptionIndex?.integerValue;
  const correctOptionIndex =
    rawIdx !== undefined && rawIdx !== null ? Number.parseInt(String(rawIdx), 10) || 0 : 0;

  const arrVal = fields.options?.arrayValue as { values?: { stringValue?: unknown }[] } | undefined;
  const options = (arrVal?.values ?? []).map((o) =>
    o?.stringValue !== undefined && o?.stringValue !== null ? String(o.stringValue) : '',
  );

  return { id, text, options, correctOptionIndex };
}

export function questionToFirestoreMap(q: ChallengeQuestion): Record<string, unknown> {
  return {
    mapValue: {
      fields: {
        id: { stringValue: q.id },
        text: { stringValue: q.text },
        correctOptionIndex: { integerValue: String(q.correctOptionIndex) },
        options: {
          arrayValue: {
            values: q.options.map((opt) => ({ stringValue: opt })),
          },
        },
      },
    },
  };
}

export interface ChallengeModelProps {
  id: string;
  title: string;
  description?: string;
  stream?: string;
  questions?: ChallengeQuestion[];
  isActive?: boolean;
  createdAt?: Date | null;
  createdBy?: string;
}

export class ChallengeModel {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly stream: string;
  readonly questions: ChallengeQuestion[];
  readonly isActive: boolean;
  readonly createdAt: Date | null;
  readonly createdBy: string;

  constructor(props: ChallengeModelProps) {
    this.id = props.id;
    this.title = props.title;
    this.description = props.description ?? '';
    this.stream = props.stream ?? 'both';
    this.questions = props.questions ?? [];
    this.isActive = props.isActive ?? true;
    this.createdAt = props.createdAt ?? null;
    this.createdBy = props.createdBy ?? '';
  }

  static fromFirestore(id: string, fields?: FirestoreFields | null): ChallengeModel {
    if (!fields) {
      return new ChallengeModel({ id, title: '' });
    }

    const title = fields.title?.stringValue ? String(fields.title.stringValue) : '';
    const description = fields.description?.stringValue
      ? String(fields.description.stringValue)
      : '';
    const isActive = fields.isActive?.booleanValue !== false;
    const createdBy = fields.createdBy?.stringValue ? String(fields.createdBy.stringValue) : '';

    let stream = fields.stream?.stringValue
      ? String(fields.stream.stringValue).toLowerCase().trim()
      : '';
    if (stream.length === 0) {
      const lowerTitle = title.toLowerCase();
      if (
        lowerTitle.includes('biology') ||
        lowerTitle.includes('chemistry') ||
        lowerTitle.includes('physics')
      ) {
        stream = 'natural';
      } else if (
        lowerTitle.includes('history') ||
        lowerTitle.includes('geography') ||
        lowerTitle.includes('economics')
      ) {
        stream = 'social';
      } else {
        stream = 'both';
      }
    }

    let createdAt: Date | null = null;
    const tsStr = fields.createdAt?.timestampValue;
    if (tsStr) {
      const ms = Date.parse(String(tsStr));
      if (!Number.isNaN(ms)) {
        createdAt = new Date(ms);
      }
    }

    const arrVal = fields.questions?.arrayValue as { values?: unknown[] } | undefined;
    const questions: ChallengeQuestion[] = [];
    for (const q of arrVal?.values ?? []) {
      if (q && typeof q === 'object') {
        questions.push(questionFromFirestoreMap(q as Record<string, unknown>));
      }
    }

    return new ChallengeModel({
      id,
      title,
      description,
      stream,
      questions,
      isActive,
      createdAt,
      createdBy,
    });
  }

  toFirestoreFields(): { fields: Record<string, unknown> } {
    return {
      fields: {
        title: { stringValue: this.title },
        description: { stringValue: this.description },
        stream: { stringValue: this.stream },
        isActive: { booleanValue: this.isActive },
        createdBy: { stringValue: this.createdBy },
        createdAt: {
          timestampValue: (this.createdAt ?? new Date()).toISOString(),
        },
        questions: {
          arrayValue: {
            values: this.questions.map(questionToFirestoreMap),
          },
        },
      },
    };
  }
}

export interface ChallengeSubmissionProps {
  challengeId: string;
  uid: string;
  userEmail?: string;
  answers: number[];
  score: number;
  totalQuestions: number;
  submittedAt?: Date | null;
}

export class ChallengeSubmissionModel {
  readonly challengeId: string;
  readonly uid: string;
  readonly userEmail: string;
  readonly answers: number[];
  readonly score: number;
  readonly totalQuestions: number;
  readonly submittedAt: Date | null;

  constructor(props: ChallengeSubmissionProps) {
    this.challengeId = props.challengeId;
    this.uid = props.uid;
    this.userEmail = props.userEmail ?? '';
    this.answers = props.answers;
    this.score = props.score;
    this.totalQuestions = props.totalQuestions;
    this.submittedAt = props.submittedAt ?? null;
  }

  static fromFirestore(_docId: string, fields?: FirestoreFields | null): ChallengeSubmissionModel {
    if (!fields) {
      return new ChallengeSubmissionModel({
        challengeId: '',
        uid: '',
        userEmail: '',
        answers: [],
        score: 0,
        totalQuestions: 0,
      });
    }

    const challengeId = fields.challengeId?.stringValue
      ? String(fields.challengeId.stringValue)
      : '';
    const uid = fields.uid?.stringValue ? String(fields.uid.stringValue) : '';
    const userEmail = fields.userEmail?.stringValue ? String(fields.userEmail.stringValue) : uid;
    const score =
      Number.parseInt(
        fields.score?.integerValue !== undefined ? String(fields.score.integerValue) : '0',
        10,
      ) || 0;
    const totalQuestions =
      Number.parseInt(
        fields.totalQuestions?.integerValue !== undefined
          ? String(fields.totalQuestions.integerValue)
          : '0',
        10,
      ) || 0;

    let submittedAt: Date | null = null;
    const ts = fields.submittedAt?.timestampValue;
    if (ts) {
      const ms = Date.parse(String(ts));
      if (!Number.isNaN(ms)) submittedAt = new Date(ms);
    }

    const ansVal = fields.answers?.arrayValue as
      { values?: { integerValue?: unknown }[] } | undefined;
    const answers: number[] = (ansVal?.values ?? []).map((a) => {
      const parsed = Number.parseInt(
        a?.integerValue !== undefined ? String(a.integerValue) : '-1',
        10,
      );
      return Number.isNaN(parsed) ? -1 : parsed;
    });

    return new ChallengeSubmissionModel({
      challengeId,
      uid,
      userEmail,
      answers,
      score,
      totalQuestions,
      submittedAt,
    });
  }

  toFirestoreFields(): { fields: Record<string, unknown> } {
    return {
      fields: {
        challengeId: { stringValue: this.challengeId },
        uid: { stringValue: this.uid },
        userEmail: { stringValue: this.userEmail },
        score: { integerValue: String(this.score) },
        totalQuestions: { integerValue: String(this.totalQuestions) },
        submittedAt: {
          timestampValue: (this.submittedAt ?? new Date()).toISOString(),
        },
        answers: {
          arrayValue: {
            values: this.answers.map((a) => ({ integerValue: String(a) })),
          },
        },
      },
    };
  }
}
