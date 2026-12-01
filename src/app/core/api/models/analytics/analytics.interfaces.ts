import type { Currency, Language } from '../common/common.enums';
import type {
  PeriodPreset,
  PeriodSeries,
  ReportType,
  TimelineSeries,
  TimelineStep,
  TipKind,
} from './analytics.enums';

// ---- Analytics (schemas/analytics.py) ----
// AnalyticsQuery
export interface AnalyticsQuery {
  period?: PeriodPreset | null;
  date?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  wallet_id?: number | null;
  currency?: Currency;
}
// CategoriesQuery
export interface CategoriesQuery extends AnalyticsQuery {
  type?: ReportType;
}
// TimelineQuery
export interface TimelineQuery extends AnalyticsQuery {
  group_by?: TimelineStep | null;
}
// PeriodResponse
export interface PeriodResponse {
  date_from: string;
  date_to: string;
}
// ComparedTotal (base)
export interface ComparedTotal {
  amount: string;
  share: number;
  operations: number;
  previous_amount: string;
  change_percent: number | null;
}
// SubcategoryTotal
export interface SubcategoryTotal extends ComparedTotal {
  subcategory: string;
}
// CategoryTotal
export interface CategoryTotal extends ComparedTotal {
  category: string;
  subcategories: SubcategoryTotal[];
}
// PreviousPeriod
export interface PreviousPeriod {
  period: PeriodResponse;
  income: string;
  expense: string;
  net: string;
  income_change_percent: number | null;
  expense_change_percent: number | null;
}
// SummaryResponse
export interface SummaryResponse {
  period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  income: string;
  expense: string;
  net: string;
  expense_by_category: CategoryTotal[];
  income_by_category: CategoryTotal[];
  previous: PreviousPeriod;
}
// CategoryDataset
export interface CategoryDataset {
  key: PeriodSeries;
  data: number[];
}
// CategoriesResponse
export interface CategoriesResponse {
  period: PeriodResponse;
  previous_period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  type: ReportType;
  labels: string[];
  datasets: CategoryDataset[];
}
// TimelineDataset
export interface TimelineDataset {
  key: TimelineSeries;
  data: number[];
}
// TimelineResponse
export interface TimelineResponse {
  period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  group_by: TimelineStep;
  labels: string[];
  datasets: TimelineDataset[];
}
// TipResponse
export interface TipResponse {
  kind: TipKind;
  category: string | null;
  text: string;
}
// TipsResponse
export interface TipsResponse {
  period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  language: Language;
  summary: string | null;
  tips: TipResponse[];
}
