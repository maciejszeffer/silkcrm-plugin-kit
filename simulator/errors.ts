/** Wspólne dla stanu symulatora: kształt obiektu i odmowa z kodem ze specyfikacji. */
export type Json = Record<string, unknown>;

export class SimError extends Error {
  readonly code: string;
  readonly details: Json | undefined;
  constructor(code: string, details?: Json) {
    super(code);
    this.code = code;
    this.details = details;
  }
}

export function exactlyOne(body: Json, fields: string[]): void {
  if (fields.filter((field) => body[field] !== undefined).length !== 1) {
    throw new SimError("invalid_request", { issues: [`podaj dokładnie jedno z: ${fields.join(", ")}`] });
  }
}
