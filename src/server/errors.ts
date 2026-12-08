export class AccessError extends Error {
  readonly status: number;
  readonly code: string;
  readonly destination?: string;
  constructor(
    status: number,
    code: string,
    message: string,
    destination?: string,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.destination = destination;
  }
}
