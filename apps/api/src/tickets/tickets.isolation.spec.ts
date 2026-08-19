// Extends the Day 4 isolation suite (see
// organizations/organizations.isolation.spec.ts) to the Day 5 ticket
// routes. Same convention-test shape: boot the real app, log in as a
// genuine member of org A, and assert every /orgs/:orgId/tickets... route
// 404s when pointed at org B's id.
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

describe("Ticket isolation", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let orgAId: string;
  let orgBId: string;
  let userAId: string;
  let ticketAId: string;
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
      data: { name: `Ticket Isolation Org A ${suffix}`, slug: `ticket-isolation-org-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Ticket Isolation Org B ${suffix}`, slug: `ticket-isolation-org-b-${suffix}` },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const userAEmail = `ticket-isolation-a-${suffix}@test.local`;
    const userA = await prisma.user.create({
      data: { email: userAEmail, passwordHash, fullName: "Ticket Isolation User A", platformRole: null },
    });
    userAId = userA.id;
    await prisma.orgMembership.create({ data: { userId: userAId, organizationId: orgAId, role: "employee" } });

    const ticketA = await prisma.ticket.create({
      data: { organizationId: orgAId, createdBy: userAId, title: "Org A seed ticket" },
    });
    ticketAId = ticketA.id;

    // Logged in once and reused across every case below -- see the Day 4
    // suite for why (rate limiting on /auth/login).
    const loginRes = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: userAEmail, password: TEST_PASSWORD })
      .expect(200);
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await prisma.ticketEvent.deleteMany({ where: { ticketId: ticketAId } });
    await prisma.ticket.deleteMany({ where: { organizationId: { in: [orgAId, orgBId] } } });
    await prisma.orgMembership.deleteMany({ where: { organizationId: { in: [orgAId, orgBId] } } });
    await prisma.user.deleteMany({ where: { id: userAId } });
    await prisma.organization.deleteMany({ where: { id: { in: [orgAId, orgBId] } } });
    await app.close();
  });

  function authed(method: "get" | "patch" | "post" | "delete", path: string) {
    return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${accessToken}`);
  }

  // Positive control: proves the 404s below come from tenant isolation,
  // not from the routes being broken outright.
  it("user A can create and read a ticket in their own org", async () => {
    const createRes = await authed("post", `/orgs/${orgAId}/tickets`).send({ title: "Printer jam" });
    expect(createRes.status).toBe(201);

    const getRes = await authed("get", `/orgs/${orgAId}/tickets/${createRes.body.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.id).toBe(createRes.body.id);
    expect(getRes.body.events).toHaveLength(1);
  });

  // OrgGuard 404s before the route handler (or its ZodValidationPipe)
  // ever runs, so the :ticketId / body values below are deliberately
  // arbitrary placeholders -- see the Day 4 suite for the same pattern.
  const arbitraryTicketId = randomUUID();
  const ticketScopedRoutes: {
    name: string;
    method: "get" | "patch" | "post" | "delete";
    path: () => string;
    body?: Record<string, unknown>;
  }[] = [
    { name: "GET /orgs/:orgId/tickets", method: "get", path: () => `/orgs/${orgBId}/tickets` },
    {
      name: "POST /orgs/:orgId/tickets",
      method: "post",
      path: () => `/orgs/${orgBId}/tickets`,
      body: { title: "Hacked ticket" },
    },
    {
      name: "GET /orgs/:orgId/tickets/:ticketId",
      method: "get",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}`,
    },
    {
      name: "PATCH /orgs/:orgId/tickets/:ticketId/status",
      method: "patch",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}/status`,
      body: { status: "in_progress" },
    },
    {
      name: "POST /orgs/:orgId/tickets/:ticketId/assign",
      method: "post",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}/assign`,
      body: { technicianId: null },
    },
    {
      name: "POST /orgs/:orgId/tickets/:ticketId/comments",
      method: "post",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}/comments`,
      body: { text: "Hacked comment" },
    },
    {
      name: "POST /orgs/:orgId/tickets/:ticketId/attachments/presign",
      method: "post",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}/attachments/presign`,
      body: { fileName: "x.png", sizeBytes: 100 },
    },
    {
      name: "POST /orgs/:orgId/tickets/:ticketId/attachments/confirm",
      method: "post",
      path: () => `/orgs/${orgBId}/tickets/${arbitraryTicketId}/attachments/confirm`,
      body: { s3Key: `tickets/${arbitraryTicketId}/x.png`, fileName: "x.png" },
    },
  ];

  for (const route of ticketScopedRoutes) {
    it(`${route.name} returns 404 for a user from a different org`, async () => {
      const req = authed(route.method, route.path());
      const res = route.body ? await req.send(route.body) : await req;
      expect(res.status).toBe(404);
    });
  }
});
