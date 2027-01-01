import { useQueryClient } from "@tanstack/react-query";
import { useMatch, useRevalidator } from "react-router";
import { teamsLiveQueryOptions } from "@/queries/teams-live-query";

export function useRefreshFlags() {
  const queryClient = useQueryClient();
  const playerRecords = useMatch("/records/players/*");
  const { revalidate } = useRevalidator();

  return () => {
    // Online players come from the team view, while records use route loaders.
    queryClient.invalidateQueries({ queryKey: teamsLiveQueryOptions.queryKey });
    if (playerRecords) revalidate();
  };
}
