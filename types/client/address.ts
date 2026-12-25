import type { AddressFromToFilter } from 'types/api/address';

export const HOLDER_CHART_PERIODS = [ '24h', '7d', '30d', '90d' ] as const;
export type HolderChartPeriod = typeof HOLDER_CHART_PERIODS[number];

export type CsvExportParams = {
  type: 'transactions' | 'internal-transactions' | 'token-transfers';
  filterType?: 'address';
  filterValue?: AddressFromToFilter;
} | {
  type: 'logs';
  filterType?: 'topic';
  filterValue?: string;
} | {
  type: 'holders' | 'distribution';
  filterType?: undefined;
  filterValue?: undefined;
} | {
  type: 'holder-chart';
  filterType?: undefined;
  filterValue?: undefined;
  period: HolderChartPeriod;
} | {
  type: 'epoch-rewards';
  filterType?: undefined;
  filterValue?: undefined;
};
