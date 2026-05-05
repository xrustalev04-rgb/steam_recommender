import { Link, useLocation } from "wouter";
import { useState } from "react";
import { useSteam } from "@/components/SteamContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";

export default function Home() {
  const { setCurrentSteamId } = useSteam();
  const [input, setInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      setCurrentSteamId(input.trim());
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#1b2838] p-4 text-[#c7d5e0]">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="64" height="64" fill="currentColor" className="text-[#66c0f4]">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3-13.5V9h-1.5v2.5H15v1.5h-1.5V17h-1.5v-4H10.5V9h-1.5V6.5H12V5h1.5v1.5H15z"/>
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Steam Game Recommender</h1>
          <p className="text-[#8f98a0]">
            Enter your Steam ID to discover your next favorite game. We analyze your library to find games you'll actually play.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="relative">
          <Input 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter 64-bit Steam ID (e.g. 76561198...)" 
            className="w-full pl-10 py-6 text-lg bg-[#2a475e] border-[#1b2838] focus-visible:ring-[#66c0f4] text-white"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8f98a0]" size={20} />
          <Button type="submit" className="absolute right-2 top-1/2 -translate-y-1/2 bg-[#66c0f4] hover:bg-[#66c0f4]/80 text-[#1b2838] font-bold">
            Analyze
          </Button>
        </form>

        <div className="text-center text-sm text-[#8f98a0]">
          Make sure your game details are set to "Public" on your Steam profile.
        </div>
      </div>
    </div>
  );
}
