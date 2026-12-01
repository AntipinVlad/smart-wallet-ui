// PeriodPreset
export const PeriodPreset = {
  Month: 'month',
  Quarter: 'quarter',
  Year: 'year',
} as const;

export type PeriodPreset = (typeof PeriodPreset)[keyof typeof PeriodPreset];

// TimelineStep
export const TimelineStep = {
  Day: 'day',
  Week: 'week',
  Month: 'month',
} as const;

export type TimelineStep = (typeof TimelineStep)[keyof typeof TimelineStep];

// TimelineSeries
export const TimelineSeries = {
  Income: 'income',
  Expense: 'expense',
  Net: 'net',
} as const;

export type TimelineSeries = (typeof TimelineSeries)[keyof typeof TimelineSeries];

// ReportType
export const ReportType = {
  Expense: 'expense',
  Income: 'income',
} as const;

export type ReportType = (typeof ReportType)[keyof typeof ReportType];

// PeriodSeries
export const PeriodSeries = {
  Current: 'current',
  Previous: 'previous',
} as const;

export type PeriodSeries = (typeof PeriodSeries)[keyof typeof PeriodSeries];

// TipKind
export const TipKind = {
  Observation: 'observation',
  Warning: 'warning',
  Advice: 'advice',
} as const;

export type TipKind = (typeof TipKind)[keyof typeof TipKind];
