import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type {} from "../common/types/org-context";

// The guard-verified orgId -- ARCHITECTURE.md §4: "services receive orgId
// as an explicit first argument." Only valid on routes behind OrgGuard;
// using it elsewhere returns undefined.
export const CurrentOrgId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<Request>();
  return request.orgId as string;
});
