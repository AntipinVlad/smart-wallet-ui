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
/** @schemaNone query params, not validated */
export interface AnalyticsQuery {
  period?: PeriodPreset | null;
  date?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  wallet_id?: number | null;
  currency?: Currency;
}
/** @schemaNone query params, not validated */
export interface CategoriesQuery extends AnalyticsQuery {
  type?: ReportType;
}
/** @schemaNone query params, not validated */
export interface TimelineQuery extends AnalyticsQuery {
  group_by?: TimelineStep | null;
}
/** @schema PeriodResponse */
export interface PeriodResponse {
  date_from: string;
  date_to: string;
}
/**
 * Base of the totals.
 * @schemaNone shared base of the totals, no schema of its own
 */
export interface ComparedTotal {
  amount: string;
  share: number;
  operations: number;
  previous_amount: string;
  change_percent: number | null;
}
/** @schema SubcategoryTotal */
export interface SubcategoryTotal extends ComparedTotal {
  subcategory: string;
}
/** @schema CategoryTotal */
export interface CategoryTotal extends ComparedTotal {
  category: string;
  subcategories: SubcategoryTotal[];
}
/** @schema PreviousPeriod */
export interface PreviousPeriod {
  period: PeriodResponse;
  income: string;
  expense: string;
  net: string;
  income_change_percent: number | null;
  expense_change_percent: number | null;
}
/** @schema SummaryResponse */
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
/** @schema CategoryDataset */
export interface CategoryDataset {
  key: PeriodSeries;
  data: number[];
}
/** @schema CategoriesResponse */
export interface CategoriesResponse {
  period: PeriodResponse;
  previous_period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  type: ReportType;
  labels: string[];
  datasets: CategoryDataset[];
}
/** @schema TimelineDataset */
export interface TimelineDataset {
  key: TimelineSeries;
  data: number[];
}
/** @schema TimelineResponse */
export interface TimelineResponse {
  period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  group_by: TimelineStep;
  labels: string[];
  datasets: TimelineDataset[];
}
/** @schema TipResponse */
export interface TipResponse {
  kind: TipKind;
  category: string | null;
  text: string;
}
/** @schema TipsResponse */
export interface TipsResponse {
  period: PeriodResponse;
  currency: Currency;
  wallet_id: number | null;
  language: Language;
  summary: string | null;
  tips: TipResponse[];
}
