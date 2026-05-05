import { useState } from "react";
import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetRecommendations, 
  useGetFavorites,
  useAddFavorite,
  useRemoveFavorite,
  useGetAvailableGenres,
  getGetFavoritesQueryKey,
  getGetRecommendationsQueryKey
} from "@workspace/api-client-react";
import { GameCard } from "@/components/GameCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Search, Filter, SlidersHorizontal } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";

export default function Recommendations() {
  const params = useParams<{ steamId: string }>();
  const steamId = params.steamId!;
  const queryClient = useQueryClient();

  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  
  const { data: genresData } = useGetAvailableGenres({
    query: { queryKey: ["/api/genres"] } // mock queryKey to avoid error
  });

  const { data: recommendationsData, isLoading } = useGetRecommendations(steamId, {
    genres: selectedGenres.length > 0 ? selectedGenres.join(",") : undefined,
    limit: 24
  }, {
    query: {
      enabled: !!steamId,
      queryKey: getGetRecommendationsQueryKey(steamId, { genres: selectedGenres.length > 0 ? selectedGenres.join(",") : undefined, limit: 24 })
    }
  });

  const { data: favorites } = useGetFavorites({ steamId }, {
    query: {
      enabled: !!steamId,
      queryKey: getGetFavoritesQueryKey({ steamId })
    }
  });

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) });
      }
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) });
      }
    }
  });

  const toggleGenre = (genre: string) => {
    setSelectedGenres(prev => 
      prev.includes(genre) 
        ? prev.filter(g => g !== genre)
        : [...prev, genre]
    );
  };

  const favoriteGameIds = new Set(favorites?.map(f => f.gameId) || []);

  const handleToggleFavorite = (game: any) => {
    const isFav = favoriteGameIds.has(game.appId);
    if (isFav) {
      removeFavorite.mutate({ gameId: game.appId, data: { steamId } });
    } else {
      addFavorite.mutate({ 
        gameId: game.appId, 
        data: { 
          steamId, 
          gameName: game.name, 
          headerImageUrl: game.headerImageUrl, 
          genres: game.genres 
        } 
      });
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 min-h-[calc(100vh-4rem)]">
      <div className="w-full lg:w-64 flex-shrink-0 space-y-6">
        <div>
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Filter size={18} className="text-primary" />
            Filters
          </h2>
          <div className="bg-card border border-card-border rounded-lg p-4">
            <h3 className="font-semibold mb-3 text-sm text-muted-foreground uppercase tracking-wider">Genres</h3>
            <ScrollArea className="h-[300px] pr-4">
              <div className="space-y-3">
                {genresData?.genres.map(genre => (
                  <div key={genre} className="flex items-center space-x-2">
                    <Checkbox 
                      id={`genre-${genre}`} 
                      checked={selectedGenres.includes(genre)}
                      onCheckedChange={() => toggleGenre(genre)}
                    />
                    <label 
                      htmlFor={`genre-${genre}`}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                      {genre}
                    </label>
                  </div>
                ))}
              </div>
            </ScrollArea>
            
            {selectedGenres.length > 0 && (
              <Button 
                variant="ghost" 
                size="sm" 
                className="w-full mt-4 text-muted-foreground"
                onClick={() => setSelectedGenres([])}
              >
                Clear Filters
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Recommended For You</h1>
            <p className="text-muted-foreground mt-1">
              Based on your playtime in {genresData?.genres.slice(0,3).join(", ") || "similar"} games
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="flex flex-col space-y-3">
                <Skeleton className="h-[215px] w-full rounded-md" />
                <Skeleton className="h-4 w-[250px]" />
                <Skeleton className="h-4 w-[200px]" />
              </div>
            ))}
          </div>
        ) : recommendationsData?.recommendations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed rounded-lg bg-card/30">
            <SlidersHorizontal className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">No games found</h3>
            <p className="text-muted-foreground max-w-md">
              Try adjusting your filters or importing your library if you haven't already.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
            {recommendationsData?.recommendations.map((game) => (
              <GameCard 
                key={game.appId} 
                game={game} 
                isFavorite={favoriteGameIds.has(game.appId)}
                onToggleFavorite={() => handleToggleFavorite(game)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
