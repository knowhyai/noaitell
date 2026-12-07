// Minimal structural types shared by Pages Functions and the route tests.
type SqlValue = string | number | null;
export interface Statement {
  bind(...values: SqlValue[]): Statement;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}
export interface Env {
  PAYMENTS_DB?: Database;
  WAFFO_STORE_ID?: string;
  WAFFO_MERCHANT_ID?: string;
  WAFFO_PRIVATE_KEY?: string;
  WAFFO_PRODUCT_MONTHLY?: string;
  WAFFO_PRODUCT_DAY?: string;
  WAFFO_PRODUCT_YEARLY?: string;
  PRO_SESSION_SECRET?: string;
}
export interface Context { request: Request; env: Env }
