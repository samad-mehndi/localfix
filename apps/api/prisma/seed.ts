// Idempotent demo data: 3 orgs, an owner + 2 employees each, 2 platform
// technicians, 1 platform admin, and ~25 devices spread unevenly across
// the orgs. Safe to re-run -- every write is an upsert keyed on the same
// natural key (slug/email/org+name) the unique constraints already use.
import "dotenv/config";
import * as argon2 from "argon2";
import {
  PrismaClient,
  type DeviceCategory,
  type DeviceStatus,
  type MetricName,
  type OrgRole,
  type PlatformRole,
  type TicketPriority,
} from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "Password123!";

interface AlertRuleDefault {
  metric: MetricName;
  threshold: number;
  sustainedS: number;
  priority: TicketPriority;
  cooldownS: number;
}

// "Sensible" starting points for an MSP watching small-business hardware,
// not tuned against real fleet data -- an org can always override any of
// these per metric once alert_rules CRUD exists (Day 13).
const DEFAULT_ALERT_RULES: AlertRuleDefault[] = [
  { metric: "cpu_pct", threshold: 90, sustainedS: 300, priority: "high", cooldownS: 3600 },
  { metric: "mem_pct", threshold: 90, sustainedS: 300, priority: "high", cooldownS: 3600 },
  // Running out of disk breaks things fast and doesn't self-correct the
  // way a CPU/memory spike often does -- shorter sustain, higher priority.
  { metric: "disk_pct", threshold: 90, sustainedS: 60, priority: "critical", cooldownS: 3600 },
  // Milliseconds, not percent -- 1s ping to the API is a real network
  // problem, not noise.
  { metric: "latency_ms", threshold: 1000, sustainedS: 120, priority: "medium", cooldownS: 3600 },
];

interface PersonSeed {
  email: string;
  fullName: string;
}

interface DeviceSeed {
  name: string;
  category: DeviceCategory;
  status: DeviceStatus;
  hostname: string | null;
  os: string | null;
  ipAddress: string | null;
  // Minutes before now -- null means the device has never checked in
  // (matches status: 'unmonitored').
  lastHeartbeatMinutesAgo: number | null;
}

interface OrgSeed {
  name: string;
  slug: string;
  owner: PersonSeed;
  employees: PersonSeed[];
  devices: DeviceSeed[];
}

const DAY_MINUTES = 24 * 60;

const ORGS: OrgSeed[] = [
  {
    name: "Richardson Dental",
    slug: "richardson-dental",
    owner: { email: "owner@richardsondental.com", fullName: "Dr. Susan Richardson" },
    employees: [
      { email: "employee1@richardsondental.com", fullName: "Maria Gomez" },
      { email: "employee2@richardsondental.com", fullName: "Tom Nguyen" },
    ],
    devices: [
      { name: "Reception-PC-01", category: "computer", status: "online", hostname: "recept-pc-01", os: "Windows 11", ipAddress: "192.168.10.11", lastHeartbeatMinutesAgo: 1 },
      { name: "Reception-PC-02", category: "computer", status: "online", hostname: "recept-pc-02", os: "Windows 11", ipAddress: "192.168.10.12", lastHeartbeatMinutesAgo: 2 },
      { name: "Ops-Room-PC-01", category: "computer", status: "warning", hostname: "ops-pc-01", os: "Windows 10", ipAddress: "192.168.10.13", lastHeartbeatMinutesAgo: 4 },
      { name: "Dr-Richardson-Laptop", category: "computer", status: "online", hostname: "dr-richardson-laptop", os: "macOS 15", ipAddress: "192.168.10.14", lastHeartbeatMinutesAgo: 1 },
      { name: "Breakroom-PC", category: "computer", status: "offline", hostname: "breakroom-pc", os: "Windows 10", ipAddress: "192.168.10.15", lastHeartbeatMinutesAgo: 6 * DAY_MINUTES },
      { name: "Front-Desk-Printer", category: "printer", status: "online", hostname: null, os: null, ipAddress: "192.168.10.21", lastHeartbeatMinutesAgo: 15 },
      { name: "Xray-Printer", category: "printer", status: "unmonitored", hostname: null, os: null, ipAddress: "192.168.10.22", lastHeartbeatMinutesAgo: null },
      { name: "Office-Router", category: "network", status: "online", hostname: null, os: null, ipAddress: "192.168.10.1", lastHeartbeatMinutesAgo: 1 },
      { name: "Wifi-AP-Lobby", category: "network", status: "online", hostname: null, os: null, ipAddress: "192.168.10.2", lastHeartbeatMinutesAgo: 5 },
      { name: "Backoffice-Server", category: "server", status: "online", hostname: "backoffice-srv", os: "Ubuntu 22.04", ipAddress: "192.168.10.30", lastHeartbeatMinutesAgo: 1 },
      { name: "POS-Terminal-01", category: "pos", status: "online", hostname: "pos-01", os: "Windows 10", ipAddress: "192.168.10.40", lastHeartbeatMinutesAgo: 8 },
      { name: "Scanner-01", category: "other", status: "unmonitored", hostname: null, os: null, ipAddress: "192.168.10.23", lastHeartbeatMinutesAgo: null },
    ],
  },
  {
    name: "ABC Law",
    slug: "abc-law",
    owner: { email: "owner@abclaw.com", fullName: "James Abernathy" },
    employees: [
      { email: "employee1@abclaw.com", fullName: "Priya Shah" },
      { email: "employee2@abclaw.com", fullName: "Chris Boyd" },
    ],
    devices: [
      { name: "Partner-Laptop-01", category: "computer", status: "online", hostname: "partner-laptop-01", os: "Windows 11", ipAddress: "192.168.20.11", lastHeartbeatMinutesAgo: 2 },
      { name: "Partner-Laptop-02", category: "computer", status: "online", hostname: "partner-laptop-02", os: "macOS 15", ipAddress: "192.168.20.12", lastHeartbeatMinutesAgo: 3 },
      { name: "Paralegal-PC-01", category: "computer", status: "warning", hostname: "paralegal-pc-01", os: "Windows 10", ipAddress: "192.168.20.13", lastHeartbeatMinutesAgo: 7 },
      { name: "Paralegal-PC-02", category: "computer", status: "online", hostname: "paralegal-pc-02", os: "Windows 11", ipAddress: "192.168.20.14", lastHeartbeatMinutesAgo: 2 },
      { name: "Reception-PC", category: "computer", status: "unmonitored", hostname: null, os: null, ipAddress: "192.168.20.15", lastHeartbeatMinutesAgo: null },
      { name: "Conference-Room-Printer", category: "printer", status: "online", hostname: null, os: null, ipAddress: "192.168.20.21", lastHeartbeatMinutesAgo: 20 },
      { name: "File-Server", category: "server", status: "online", hostname: "file-srv", os: "Ubuntu 22.04", ipAddress: "192.168.20.30", lastHeartbeatMinutesAgo: 1 },
      { name: "Office-Router", category: "network", status: "offline", hostname: null, os: null, ipAddress: "192.168.20.1", lastHeartbeatMinutesAgo: 3 * DAY_MINUTES },
    ],
  },
  {
    name: "Green Bowl",
    slug: "green-bowl",
    owner: { email: "owner@greenbowl.com", fullName: "Elena Torres" },
    employees: [
      { email: "employee1@greenbowl.com", fullName: "Marcus Webb" },
      { email: "employee2@greenbowl.com", fullName: "Sofia Ruiz" },
    ],
    devices: [
      { name: "POS-Terminal-01", category: "pos", status: "online", hostname: "pos-01", os: "Windows 10", ipAddress: "192.168.30.11", lastHeartbeatMinutesAgo: 1 },
      { name: "POS-Terminal-02", category: "pos", status: "warning", hostname: "pos-02", os: "Windows 10", ipAddress: "192.168.30.12", lastHeartbeatMinutesAgo: 9 },
      { name: "Kitchen-Display", category: "other", status: "online", hostname: "kitchen-display", os: "Linux", ipAddress: "192.168.30.13", lastHeartbeatMinutesAgo: 2 },
      { name: "Office-PC", category: "computer", status: "online", hostname: "office-pc", os: "Windows 11", ipAddress: "192.168.30.14", lastHeartbeatMinutesAgo: 3 },
      { name: "Wifi-Router", category: "network", status: "unmonitored", hostname: null, os: null, ipAddress: "192.168.30.1", lastHeartbeatMinutesAgo: null },
    ],
  },
];

const PLATFORM_STAFF: (PersonSeed & { platformRole: PlatformRole })[] = [
  { email: "admin@localfix.dev", fullName: "LocalFix Admin", platformRole: "admin" },
  { email: "tech1@localfix.dev", fullName: "Alex Rivera", platformRole: "technician" },
  { email: "tech2@localfix.dev", fullName: "Jordan Lee", platformRole: "technician" },
];

function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

async function upsertUser(person: PersonSeed, platformRole: PlatformRole | null, passwordHash: string) {
  return prisma.user.upsert({
    where: { email: person.email },
    update: { fullName: person.fullName, platformRole, passwordHash },
    create: { email: person.email, fullName: person.fullName, platformRole, passwordHash },
  });
}

async function upsertMembership(userId: string, organizationId: string, role: OrgRole): Promise<void> {
  await prisma.orgMembership.upsert({
    where: { userId_organizationId: { userId, organizationId } },
    update: { role },
    create: { userId, organizationId, role },
  });
}

async function upsertDevice(organizationId: string, spec: DeviceSeed): Promise<void> {
  const lastHeartbeatAt = spec.lastHeartbeatMinutesAgo === null ? null : minutesAgo(spec.lastHeartbeatMinutesAgo);
  const data = {
    category: spec.category,
    status: spec.status,
    hostname: spec.hostname,
    os: spec.os,
    ipAddress: spec.ipAddress,
    lastHeartbeatAt,
  };

  await prisma.device.upsert({
    where: { organizationId_name: { organizationId, name: spec.name } },
    update: data,
    create: { organizationId, name: spec.name, ...data },
  });
}

// No compound unique key exists for Prisma's own upsert() to target here
// -- idx_alert_rules_default_metric is a partial index (organization_id
// IS NULL), which the Prisma schema DSL can't express (see the note at
// the top of schema.prisma). find-then-write instead.
async function upsertDefaultAlertRule(rule: AlertRuleDefault): Promise<void> {
  const existing = await prisma.alertRule.findFirst({
    where: { organizationId: null, metric: rule.metric },
  });
  const data = {
    threshold: rule.threshold,
    sustainedS: rule.sustainedS,
    priority: rule.priority,
    cooldownS: rule.cooldownS,
  };

  if (existing) {
    await prisma.alertRule.update({ where: { id: existing.id }, data });
  } else {
    await prisma.alertRule.create({ data: { organizationId: null, metric: rule.metric, ...data } });
  }
}

async function main(): Promise<void> {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });

  for (const staff of PLATFORM_STAFF) {
    await upsertUser(staff, staff.platformRole, passwordHash);
  }
  console.log(`Seeded platform staff: ${PLATFORM_STAFF.length} users`);

  for (const rule of DEFAULT_ALERT_RULES) {
    await upsertDefaultAlertRule(rule);
  }
  console.log(`Seeded platform default alert rules: ${DEFAULT_ALERT_RULES.length} metrics`);

  for (const orgSeed of ORGS) {
    const org = await prisma.organization.upsert({
      where: { slug: orgSeed.slug },
      update: { name: orgSeed.name },
      create: { name: orgSeed.name, slug: orgSeed.slug },
    });

    const owner = await upsertUser(orgSeed.owner, null, passwordHash);
    await upsertMembership(owner.id, org.id, "owner");

    for (const employee of orgSeed.employees) {
      const employeeUser = await upsertUser(employee, null, passwordHash);
      await upsertMembership(employeeUser.id, org.id, "employee");
    }

    for (const deviceSpec of orgSeed.devices) {
      await upsertDevice(org.id, deviceSpec);
    }

    console.log(
      `Seeded ${org.name}: 1 owner, ${orgSeed.employees.length} employees, ${orgSeed.devices.length} devices`,
    );
  }

  const totalDevices = ORGS.reduce((sum, org) => sum + org.devices.length, 0);
  console.log(`\nTotal devices seeded: ${totalDevices}`);
  console.log(`All seed accounts use the password: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
