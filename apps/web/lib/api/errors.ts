// Mirrors the API's RFC 7807 problem+json shape (ARCHITECTURE.md §9).
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
    this.status = problem.status;
    this.title = problem.title;
  }
}
