import type { MyOrganization } from "@/lib/api/types";
import { OrgSwitcher } from "./org-switcher";
import { UserMenu } from "./user-menu";

// The "health header" ROADMAP.md's Day 6 entry refers to -- no device
// health data exists yet (that's Day 7+), so for now it's the persistent
// top bar: org switcher and the current user.
export function Header({ org }: { org: MyOrganization }) {
  return (
    <header className="flex h-14 items-center justify-between border-b px-4">
      <OrgSwitcher current={org} />
      <UserMenu />
    </header>
  );
}
