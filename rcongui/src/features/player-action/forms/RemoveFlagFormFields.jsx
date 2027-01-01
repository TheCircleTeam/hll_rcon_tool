import {
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cmd } from "@/utils/fetchUtils";
import { playerProfileQueryOptions } from "@/queries/player-profile-query";
import { ClientError } from "@/components/shared/ClientError";
import Emoji from "@/components/shared/Emoji";
import { useRefreshFlags } from "../useRefreshFlags";

export const RemoveFlagFormFields = ({ recipients }) => {
  const player = recipients[0];
  const playerId = player?.player_id ?? player?.profile?.player_id;
  const queryClient = useQueryClient();
  const refreshFlags = useRefreshFlags();
  const profileQuery = playerProfileQueryOptions(playerId, {
    throwRouteError: false,
  });
  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({
    ...profileQuery,
    enabled: !!playerId,
  });
  const remove = useMutation({
    mutationFn: (flagId) =>
      cmd.UNFLAG_PLAYER({
        payload: { flag_id: flagId, player_id: playerId },
        throwRouteError: false,
      }),
    onSuccess: () => {
      refreshFlags();
      return queryClient.invalidateQueries({ queryKey: profileQuery.queryKey });
    },
  });

  if (isLoading) return <>Loading flags…</>;
  if (error) return <ClientError error={error} />;
  if (!profile) return <>Player not found</>;

  return (
    <>
      {remove.error && <ClientError error={remove.error} />}
      <ListItemText
        primary={player.name || profile.names[0]?.name || playerId}
      />
      <List aria-label="Player flags">
        {profile.flags.map((flag) => (
          <ListItem
            key={flag.id}
            secondaryAction={
              <IconButton
                color="error"
                edge="end"
                aria-label={`Remove flag ${flag.flag}`}
                title="Remove Flag"
                disabled={remove.isPending}
                onClick={() => remove.mutate(flag.id)}
              >
                <DeleteIcon />
              </IconButton>
            }
          >
            <ListItemAvatar>
              <Emoji emoji={flag.flag} size={24} />
            </ListItemAvatar>
            <ListItemText primary={flag.comment} secondary={flag.modified} />
          </ListItem>
        ))}
        {!profile.flags.length && <ListItem>This player has no flags</ListItem>}
      </List>
    </>
  );
};
