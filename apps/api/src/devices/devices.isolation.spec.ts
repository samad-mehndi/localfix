// Extends the isolation suite (see organizations.isolation.spec.ts,
// tickets.isolation.spec.ts) to the Day 7 device routes. Same
// convention-test shape: boot the real app, log in as a genuine member of
// org A, and assert every /orgs/:orgId/devices... route 404s when pointed
// at org B's id.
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

describe("Device isolation", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let orgAId: string;
  let orgBId: string;
  let userAId: string;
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
      data: { name: `Device Isolation Org A ${suffix}`, slug: `device-isolation-org-a-${suffix}` },
    });
    const orgB = await prisma.organization.create({
      data: { name: `Device Isolation Org B ${suffix}`, slug: `device-isolation-org-b-${suffix}` },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const userAEmail = `device-isolation-a-${suffix}@test.local`;
    const userA = await prisma.user.create({
      data: { email: userAEmail, passwordHash, fullName: "Device Isolation User A", platformRole: null },
    });
    userAId = userA.id;
    // Owner, not employee -- create/update/delete are owner-only, and the
    // positive control below needs those to actually succeed on org A.
    await prisma.orgMembership.create({ data: { userId: userAId, organizationId: orgAId, role: "owner" } });

    // Logged in once and reused across every case below -- see the Day 4
    // suite for why (rate limiting on /auth/login).
    const loginRes = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email: userAEmail, password: TEST_PASSWORD })
      .expect(200);
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await prisma.device.deleteMany({ where: { organizationId: { in: [orgAId, orgBId] } } });
    await prisma.orgMembership.deleteMany({ where: { organizationId: { in: [orgAId, orgBId] } } });
    await prisma.user.deleteMany({ where: { id: userAId } });
    await prisma.organization.deleteMany({ where: { id: { in: [orgAId, orgBId] } } });
    await app.close();
  });

  function authed(method: "get" | "patch" | "post" | "delete", path: string) {
    return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${accessToken}`);
  }

  // Positive control: proves the 404s below come from tenant isolation,
  // not from the routes (or OrgOwnerGuard) being broken outright.
  it("org A's owner can create and read a device in their own org", async () => {
    const createRes = await authed("post", `/orgs/${orgAId}/devices`).send({ name: "Reception-PC-01" });
    expect(createRes.status).toBe(201);

    const getRes = await authed("get", `/orgs/${orgAId}/devices/${createRes.body.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.id).toBe(createRes.body.id);
  });

  // OrgGuard 404s before the route handler (or OrgOwnerGuard, or its
  // ZodValidationPipe) ever runs, so the :deviceId / body values below
  // are deliberately arbitrary placeholders -- see the Day 4/5 suites for
  // the same pattern. This also proves OrgGuard runs ahead of
  // OrgOwnerGuard: an org-A OWNER still gets 404 (not 403) on org B.
  const arbitraryDeviceId = randomUUID();
  const deviceScopedRoutes: {
    name: string;
    method: "get" | "patch" | "post" | "delete";
    path: () => string;
    body?: Record<string, unknown>;
  }[] = [
    { name: "GET /orgs/:orgId/devices", method: "get", path: () => `/orgs/${orgBId}/devices` },
    {
      name: "POST /orgs/:orgId/devices",
      method: "post",
      path: () => `/orgs/${orgBId}/devices`,
      body: { name: "Hacked device" },
    },
    {
      name: "GET /orgs/:orgId/devices/:deviceId",
      method: "get",
      path: () => `/orgs/${orgBId}/devices/${arbitraryDeviceId}`,
    },
    {
      name: "PATCH /orgs/:orgId/devices/:deviceId",
      method: "patch",
      path: () => `/orgs/${orgBId}/devices/${arbitraryDeviceId}`,
      body: { name: "Renamed" },
    },
    {
      name: "DELETE /orgs/:orgId/devices/:deviceId",
      method: "delete",
      path: () => `/orgs/${orgBId}/devices/${arbitraryDeviceId}`,
    },
    {
      name: "POST /orgs/:orgId/devices/:deviceId/api-key",
      method: "post",
      path: () => `/orgs/${orgBId}/devices/${arbitraryDeviceId}/api-key`,
    },
    {
      name: "DELETE /orgs/:orgId/devices/:deviceId/api-key",
      method: "delete",
      path: () => `/orgs/${orgBId}/devices/${arbitraryDeviceId}/api-key`,
    },
  ];

  for (const route of deviceScopedRoutes) {
    it(`${route.name} returns 404 for a user from a different org`, async () => {
      const req = authed(route.method, route.path());
      const res = route.body ? await req.send(route.body) : await req;
      expect(res.status).toBe(404);
    });
  }
});
