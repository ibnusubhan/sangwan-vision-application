import * as XLSX from 'xlsx';
import type { InspectionRecord } from '../types';
import { formatLocalDateParts } from './storage';

export function exportHistoryToExcel(
  records: InspectionRecord[],
  filterSummary?: string,
): { filename: string; count: number } {
  const { dateStr } = formatLocalDateParts(new Date());

  const rows = records.map((r, index) => ({
    'No.': index + 1,
    Date: r.dateStr,
    Time: r.timeStr,
    'Part Number': r.partNumber,
    'Part Name': r.partName,
    Customer: r.customer,
    'Result (OK/NG)': r.status,
    'Match Score (%)': r.matchScore,
    'Threshold (%)': r.threshold,
    'Structure Score (%)': r.structureScore,
    'Edge Score (%)': r.edgeScore,
    'Color Score (%)': r.colorScore,
    Operator: r.operator,
    Source: r.source === 'camera' ? 'Live Camera' : 'Uploaded Image',
    Notes: r.notes || '',
  }));

  const workbook = XLSX.utils.book_new();
  const detailSheet = XLSX.utils.json_to_sheet(rows);
  detailSheet['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 10 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Inspection History');

  const okCount = records.filter((r) => r.status === 'OK').length;
  const ngCount = records.length - okCount;
  const passRate = records.length > 0 ? ((okCount / records.length) * 100).toFixed(1) : '0.0';
  const avgScore =
    records.length > 0
      ? (records.reduce((sum, r) => sum + r.matchScore, 0) / records.length).toFixed(1)
      : '0.0';

  const summaryRows = [
    { Metric: 'Report Title', Value: 'Sangwan Vision Application - Inspection History' },
    { Metric: 'Exported Date', Value: dateStr },
    { Metric: 'Filter Scope', Value: filterSummary || 'All Records' },
    { Metric: 'Total Inspections', Value: records.length },
    { Metric: 'OK (Pass)', Value: okCount },
    { Metric: 'NG (Fail)', Value: ngCount },
    { Metric: 'Pass Rate (%)', Value: passRate },
    { Metric: 'Average Match Score (%)', Value: avgScore },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 26 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const filename = `Sangwan_Vision_History_${dateStr}.xlsx`;
  XLSX.writeFile(workbook, filename);
  return { filename, count: records.length };
}
