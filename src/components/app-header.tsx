import Link from "next/link";
import { Button } from "@/components/button";
import { Logo } from "@/components/logo";
import { MenuButton, menuItem } from "@/components/menu-button";
import { MainNav } from "@/components/main-nav";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { signOut } from "@/app/auth/actions";
import { getIsModerator } from "@/lib/data";
import { Icon } from "@/components/icons/icon";
import { AskPanel } from "@/components/agents/ask-panel";
import { agentsConfigured } from "@/lib/agents/model";
import { isEnabled } from "@/lib/modules";
import { setMode } from "@/app/mode-actions";

/**
 * The signed-in header, used on every screen a signed-in person sees (the app and the public pages alike) so the main
 * navigation never disappears. On phones the account links move into a menu so the logo keeps its room.
 */
export async function AppHeader() {
  const moderator = await getIsModerator();

  return (
    <>
      <header className="border-b border-line/10 bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-1.5 sm:px-6 sm:py-4">
          <Logo className="shrink-0" />
          <div className="flex items-center gap-1 sm:gap-2">
            {isEnabled("agents") && <span className="hidden md:inline-flex"><AskPanel configured={agentsConfigured()} /></span>}
            {isEnabled("agents") && (
              <form action={setMode.bind(null, "agent")}>
                <button type="submit" className="inline-flex h-11 items-center gap-1.5 rounded-full bg-forest px-3 text-sm font-bold text-lime hover:bg-forest-deep sm:px-3.5">
                  <Icon name="message" className="h-4 w-4" /><span className="sm:hidden">Agents</span><span className="max-sm:hidden">Agent mode</span>
                </button>
              </form>
            )}
            <div className="hidden items-center gap-1 md:flex">
              {moderator && (
                <Link href="/moderation" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-charcoal/80 hover:text-ink">
                  <Icon name="nav-moderation" className="h-4 w-4" />
                  Moderation
                </Link>
              )}
              <Link href="/my-build/settings" className="rounded-xl px-3 py-2 text-sm font-semibold text-charcoal/80 hover:text-ink">
                Account and privacy
              </Link>
              <form action={signOut}>
                <Button type="submit" variant="light" className="!py-2">
                  Sign out
                </Button>
              </form>
            </div>
            <MenuButton label="Your account" icon="account" className="md:hidden">
              {isEnabled("agents") && (
                <form action={setMode.bind(null, "agent")}>
                  <button type="submit" className={menuItem}><Icon name="message" className="mr-2.5 h-5 w-5" />Agent mode</button>
                </form>
              )}
              <Link href="/overseer" className={menuItem}><Icon name="nav-moderation" className="mr-2.5 h-5 w-5" />Overseer</Link>
              {moderator && (
                <Link href="/moderation" className={menuItem}><Icon name="nav-moderation" className="mr-2.5 h-5 w-5" />Moderation</Link>
              )}
              <Link href="/my-build/settings" className={menuItem}><Icon name="settings" className="mr-2.5 h-5 w-5" />Account and privacy</Link>
              <form action={signOut} className="mt-1 border-t border-line/10 pt-1">
                <button type="submit" className={menuItem}><Icon name="sign-out" className="mr-2.5 h-5 w-5" />Sign out</button>
              </form>
            </MenuButton>
          </div>
        </div>
        <div className="hidden md:block">
          <MainNav />
        </div>
        <MobileTabBar />
      </header>
    </>
  );
}
