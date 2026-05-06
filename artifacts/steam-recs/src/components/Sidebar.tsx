import { Link, useLocation } from "wouter";
import { LayoutDashboard, Library, Star, LogOut } from "lucide-react";
import { useSteam } from "./SteamContext";
import { useGetSteamProfile, getGetSteamProfileQueryKey } from "@workspace/api-client-react";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const [location] = useLocation();
  const { currentSteamId, setCurrentSteamId } = useSteam();

  const { data: profile } = useGetSteamProfile(currentSteamId!, {
    query: {
      enabled: !!currentSteamId,
      queryKey: getGetSteamProfileQueryKey(currentSteamId!)
    }
  });

  if (!currentSteamId) return null;

  const links = [
    { href: `/dashboard/${currentSteamId}`, label: "Дашборд", icon: LayoutDashboard },
    { href: `/recommendations/${currentSteamId}`, label: "Рекомендации", icon: Library },
    { href: `/favorites/${currentSteamId}`, label: "Избранное", icon: Star },
  ];

  return (
    <aside className="w-64 bg-sidebar border-r border-sidebar-border min-h-screen flex flex-col">
      <div className="p-6">
        <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
          <span className="bg-primary text-primary-foreground p-1 rounded">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3-13.5V9h-1.5v2.5H15v1.5h-1.5V17h-1.5v-4H10.5V9h-1.5V6.5H12V5h1.5v1.5H15z" /></svg>
          </span>
          SteamRecs
        </h1>
      </div>

      <nav className="flex-1 px-4 space-y-2">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = location === link.href;
          return (
            <Link key={link.href} href={link.href} className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md transition-colors",
              isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"
            )}>
              <Icon size={18} />
              {link.label}
            </Link>
          );
        })}

        <div className="pt-2 border-t border-sidebar-border">
          <button
            onClick={() => setCurrentSteamId(null)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors text-sm"
          >
            <LogOut size={18} />
            Сменить аккаунт
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-sidebar-border">
        {profile && (
          <div className="flex items-center gap-3 overflow-hidden">
            <Avatar className="h-10 w-10 border border-border flex-shrink-0">
              <AvatarImage src={profile.avatarUrl} />
              <AvatarFallback>{profile.personaName.slice(0, 2)}</AvatarFallback>
            </Avatar>
            <div className="overflow-hidden">
              <p className="text-sm font-medium text-foreground truncate">{profile.personaName}</p>
              <p className="text-xs text-muted-foreground truncate">{profile.steamId}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
