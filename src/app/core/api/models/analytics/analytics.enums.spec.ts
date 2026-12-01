import {
  PeriodPreset,
  PeriodSeries,
  ReportType,
  TimelineSeries,
  TimelineStep,
  TipKind,
} from './analytics.enums';

describe('analytics enums', () => {
  it('PeriodPreset values and keys', () => {
    expect(Object.values(PeriodPreset)).toEqual(['month', 'quarter', 'year']);
    expect(PeriodPreset.Month).toBe('month');
    expect(PeriodPreset.Quarter).toBe('quarter');
    expect(PeriodPreset.Year).toBe('year');
  });

  it('TimelineStep values and keys', () => {
    expect(Object.values(TimelineStep)).toEqual(['day', 'week', 'month']);
    expect(TimelineStep.Day).toBe('day');
    expect(TimelineStep.Week).toBe('week');
    expect(TimelineStep.Month).toBe('month');
  });

  it('TimelineSeries values and keys', () => {
    expect(Object.values(TimelineSeries)).toEqual(['income', 'expense', 'net']);
    expect(TimelineSeries.Income).toBe('income');
    expect(TimelineSeries.Expense).toBe('expense');
    expect(TimelineSeries.Net).toBe('net');
  });

  it('ReportType values and keys', () => {
    expect(Object.values(ReportType)).toEqual(['expense', 'income']);
    expect(ReportType.Expense).toBe('expense');
    expect(ReportType.Income).toBe('income');
  });

  it('PeriodSeries values and keys', () => {
    expect(Object.values(PeriodSeries)).toEqual(['current', 'previous']);
    expect(PeriodSeries.Current).toBe('current');
    expect(PeriodSeries.Previous).toBe('previous');
  });

  it('TipKind values and keys', () => {
    expect(Object.values(TipKind)).toEqual(['observation', 'warning', 'advice']);
    expect(TipKind.Observation).toBe('observation');
    expect(TipKind.Warning).toBe('warning');
    expect(TipKind.Advice).toBe('advice');
  });
});
