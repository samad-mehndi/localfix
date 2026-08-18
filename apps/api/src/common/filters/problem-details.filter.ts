import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Request, Response } from "express";

interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
}

// ARCHITECTURE.md §9: API errors use the RFC 7807 problem+json shape.
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const { title, detail } = this.describe(exception);

    const body: ProblemDetails = {
      type: "about:blank",
      title,
      status,
      detail,
      instance: request.originalUrl,
    };

    response.status(status).contentType("application/problem+json").json(body);
  }

  private describe(exception: unknown): { title: string; detail?: string } {
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === "string") {
        return { title: exception.name.replace(/Exception$/, ""), detail: body };
      }
      const { error, message } = body as { error?: string; message?: string | string[] };
      return {
        title: error ?? exception.name.replace(/Exception$/, ""),
        detail: Array.isArray(message) ? message.join("; ") : message,
      };
    }

    this.logger.error(exception instanceof Error ? exception.stack : exception);
    return { title: "Internal Server Error" };
  }
}
