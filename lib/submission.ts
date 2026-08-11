/**
 * Shared constants for the credit submission download.
 *
 * Kept out of lib/exportWorkbook.ts because that module imports exceljs and
 * `server-only` — the client needs the filename, not the workbook builder.
 */

export const SUBMISSION_FILENAME =
  "Meridian_Door_Systems_Credit_Submission.xlsx";
