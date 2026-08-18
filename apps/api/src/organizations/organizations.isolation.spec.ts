// Day 4 convention test (ARCHITECTURE.md §4 / ROADMAP.md Day 4): "a spec
// that fails if a tenant-scoped endpoint returns another org's rows."
// Boots the real Nest app (real Postgres + Redis, same as `pnpm dev`) and
// hits every /orgs/:orgId route over HTTP as a genuine member of org A,
// asserting each one 404s when pointed at org B's id -- proving OrgGuard
// is actually wired into every route, not just that it works in isolation.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import * as argon2 from "argon2";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../app.module";
import { ProblemDetailsFilter } from "../common/filters/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";

const TEST_PASSWORD = "Isolation-Test-Password-1!";

describe("Org isolation", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let orgAId: string;
  let orgBId: string;
  let userAId: string;
  let userAEmail: string;
  let accessToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.init();

    prisma = app.get(PrismaService);

    const suffix = randomUUID().slice(0, 8);
    const passwordHash = await argon2.hash(TEST_PASSWORD, { type: argon2.argon2id });

    const orgA = await prisma.organization.create({
      data: { name: `Isolation Org A ${suffix}`, slug: `isolation-org-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Isolation Org B ${suffix}`, slug: `isolation-org-b-${suffix}` },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    userAEmail = `isolation-a-${suffix}@test.local`;
    const userA = await prisma.user.create({
      data: { email: userAEmail, passwordHash, fullName: "Isolation Test User A", platformRole: null },
    });
    userAId = userA.id;
    await prisma.orgMembership.create({ data: { userId: userAId, organizationId: orgAId, role: "employee" } });

    // Logged in once and reused across every case below -- /auth/login is
    // rate-limited per (ip, email), so re-authenticating per test case
    // would trip that limit long before this suite finishes.
    const loginRes = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: userAEmail, password: TEST_PASSWORD })
      .expect(200);
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await prisma.orgMembership.deleteMany({ where: { organizationId: { in: [orgAId, orgBId] } } });
    await prisma.user.deleteMany({ where: { id: userAId } });
    await prisma.organization.deleteMany({ where: { id: { in: [orgAId, orgBId] } } });
    await app.close();
  });

  function authed(method: "get" | "patch" | "post" | "delete", path: string) {
    return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${accessToken}`);
  }

  // Positive control: proves the 404s below come from tenant isolation,
  // not from the route/token being broken outright.
  it("user A can read their own org", async () => {
    const res = await authed("get", `/orgs/${orgAId}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(orgAId);
  });

  // OrgGuard only checks the CALLER's membership in :orgId -- it 404s
  // before the route handler (or its ZodValidationPipe) ever runs, so the
  // :userId / body values below are deliberately arbitrary placeholders.
  const arbitraryUserId = randomUUID();
  const orgScopedRoutes: {
    name: string;
    method: "get" | "patch" | "post" | "delete";
    path: () => string;
    body?: Record<string, unknown>;
  }[] = [
    { name: "GET /orgs/:orgId", method: "get", path: () => `/orgs/${orgBId}` },
    { name: "GET /orgs/:orgId/members", method: "get", path: () => `/orgs/${orgBId}/members` },
    { name: "PATCH /orgs/:orgId", method: "patch", path: () => `/orgs/${orgBId}`, body: { name: "Hacked" } },
    {
      name: "POST /orgs/:orgId/members",
      method: "post",
      path: () => `/orgs/${orgBId}/members`,
      body: { email: "placeholder@example.com", role: "employee" },
    },
    {
      name: "PATCH /orgs/:orgId/members/:userId",
      method: "patch",
      path: () => `/orgs/${orgBId}/members/${arbitraryUserId}`,
      body: { role: "owner" },
    },
    {
      name: "DELETE /orgs/:orgId/members/:userId",
      method: "delete",
      path: () => `/orgs/${orgBId}/members/${arbitraryUserId}`,
    },
  ];

  for (const route of orgScopedRoutes) {
    it(`${route.name} returns 404 for a user from a different org`, async () => {
      const req = authed(route.method, route.path());
      const res = route.body ? await req.send(route.body) : await req;
      expect(res.status).toBe(404);
    });
  }
});
