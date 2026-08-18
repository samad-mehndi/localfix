import type { OrgMembership, OrgRole, Organization, User } from "@prisma/client";

export interface PublicOrganization {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
}

export function toPublicOrganization(org: Organization): PublicOrganization {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    isActive: org.isActive,
    createdAt: org.createdAt,
  };
}

export interface OrgMemberSummary {
  userId: string;
  email: string;
  fullName: string;
  role: OrgRole;
  createdAt: Date;
}

export function toOrgMemberSummary(membership: OrgMembership & { user: User }): OrgMemberSummary {
  return {
    userId: membership.userId,
    email: membership.user.email,
    fullName: membership.user.fullName,
    role: membership.role,
    createdAt: membership.createdAt,
  };
}
