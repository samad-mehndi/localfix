"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, type ReactNode } from "react";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { useAuth } from "@/lib/auth/auth-context";
import { useOrgRoom } from "@/lib/ws/use-org-room";
import { CurrentOrgProvider } from "./org-context";

export default function OrgLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = use(params);
  const router = useRouter();
  const { status, organizations } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  // Called unconditionally (rules of hooks) -- org may not be resolved
  // yet on the first render, useOrgRoom no-ops on an undefined id.
  const org = organizations.find((candidate) => candidate.slug === orgSlug);
  useOrgRoom(org?.id);

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading…</p>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return null;
  }

  // org resolved above, from the user's own memberships (see
  // /auth/me/organizations) -- not an API call keyed on the slug, since
  // the API itself only knows orgs by id. A slug with no match is either
  // a typo or an org this user isn't a member of; both look the same
  // from here, deliberately (see OrgGuard's own 404-not-403 reasoning in
  // ARCHITECTURE.md §4).
  if (!org) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-center">
        <p className="text-muted-foreground">
          You don&apos;t have access to this organization, or it doesn&apos;t exist.
        </p>
      </div>
    );
  }

  return (
    <CurrentOrgProvider org={org}>
      <div className="flex min-h-screen">
        <Sidebar org={org} />
        <div className="flex flex-1 flex-col">
          <Header org={org} />
          <main className="flex-1 p-6">{children}</main>
        </div>
      </div>
    </CurrentOrgProvider>
  );
}
