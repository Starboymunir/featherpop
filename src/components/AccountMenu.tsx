"use client";

// The account button (the parent's avatar) with its menu. In the header on
// most pages, and floating at the top of the Home lobby, which has no header.

import { UserButton } from "@clerk/nextjs";
import { FpIcon } from "@/components/FpIcon";
import { PUSH_KEY } from "@/lib/push-client";

export function AccountMenu() {
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Link label="Leaderboard" labelIcon={<FpIcon name="trophy" size={16} />} href="/leaderboard" />
        <UserButton.Link label="Music" labelIcon={<FpIcon name="music" size={16} />} href="/music" />
        {PUSH_KEY ? (
          <UserButton.Link label="Daily reminder" labelIcon={<FpIcon name="bell" size={16} />} href="/account" />
        ) : null}
      </UserButton.MenuItems>
    </UserButton>
  );
}
