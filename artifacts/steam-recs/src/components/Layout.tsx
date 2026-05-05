import { type ReactNode, useEffect } from "react";
import { Sidebar } from "./Sidebar";
import { useSteam } from "./SteamContext";
import { useLocation } from "wouter";

export function Layout({ children }: { children: ReactNode }) {
  const { currentSteamId } = useSteam();
  const [location, setLocation] = useLocation();

  useEffect(() => {
    if (!currentSteamId && location !== "/") {
      setLocation("/");
    } else if (currentSteamId && location === "/") {
      setLocation(`/dashboard/${currentSteamId}`);
    }
  }, [currentSteamId, location, setLocation]);

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  if (!currentSteamId && location === "/") {
    return <main>{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        <div className="container mx-auto p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
