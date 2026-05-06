import { Heart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { RecommendedGame, FavoriteGame } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

interface GameCardProps {
  game: RecommendedGame | FavoriteGame;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

export function GameCard({ game, isFavorite, onToggleFavorite }: GameCardProps) {
  const isRecommended = "matchScore" in game;
  const matchScore = isRecommended ? (game as RecommendedGame).matchScore : null;
  const shortDesc = isRecommended ? (game as RecommendedGame).shortDescription : null;
  const name = "name" in game ? (game as RecommendedGame).name : (game as FavoriteGame).gameName;
  const appId = "appId" in game ? (game as RecommendedGame).appId : (game as FavoriteGame).gameId;
  const headerImage = game.headerImageUrl || `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;

  const scoreColor =
    matchScore != null
      ? matchScore > 0.8
        ? "bg-green-500/20 text-green-400 border-green-500/30"
        : matchScore > 0.5
        ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30"
        : "bg-red-500/20 text-red-400 border-red-500/30"
      : "";

  return (
    <div
      data-testid={`card-game-${appId}`}
      className="group relative rounded-md overflow-hidden bg-card border border-card-border hover:border-primary/50 transition-all duration-300 hover-elevate"
    >
      <div className="aspect-[460/215] w-full overflow-hidden relative">
        <img
          src={headerImage}
          alt={name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;
          }}
        />
        {matchScore != null && (
          <div className="absolute top-2 left-2 z-10">
            <Badge variant="outline" className={cn("backdrop-blur-md font-bold", scoreColor)}>
              {Math.round(matchScore * 100)}% совпадение
            </Badge>
          </div>
        )}
        <button
          data-testid={`button-favorite-${appId}`}
          onClick={(e) => {
            e.preventDefault();
            onToggleFavorite();
          }}
          className="absolute top-2 right-2 z-10 p-2 rounded-full bg-background/60 backdrop-blur-md border border-border hover:bg-background transition-colors"
          title={isFavorite ? "Убрать из избранного" : "Добавить в избранное"}
        >
          <Heart
            size={16}
            className={cn(isFavorite ? "fill-primary text-primary" : "text-muted-foreground")}
          />
        </button>
      </div>

      <div className="p-4 flex flex-col gap-3">
        <h3 className="font-bold text-lg leading-tight text-foreground line-clamp-1">{name}</h3>

        <div className="flex flex-wrap gap-1">
          {game.genres?.slice(0, 3).map((genre) => (
            <span key={genre} className="text-xs px-2 py-0.5 bg-secondary text-secondary-foreground rounded">
              {genre}
            </span>
          ))}
          {(game.genres?.length || 0) > 3 && (
            <span className="text-xs px-2 py-0.5 bg-secondary text-secondary-foreground rounded">
              +{(game.genres?.length || 0) - 3}
            </span>
          )}
        </div>
      </div>

      {shortDesc && (
        <div className="absolute inset-0 bg-background/95 backdrop-blur-sm p-4 flex flex-col opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
          <h3 className="font-bold text-lg mb-2">{name}</h3>
          <p className="text-sm text-muted-foreground line-clamp-6">{shortDesc}</p>
        </div>
      )}
    </div>
  );
}
