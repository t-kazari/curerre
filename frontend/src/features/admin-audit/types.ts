export interface AuditLogFilters {
  keyword: string;
  action: string;
  targetEntity: string;
  operatorId: string;
  dateFrom: string;
  dateTo: string;
}
