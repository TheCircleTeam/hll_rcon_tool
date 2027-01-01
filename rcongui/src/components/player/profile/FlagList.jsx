import { Icon, Stack } from "@mui/material";
import Emoji from "@/components/shared/Emoji";
import { ActionIconButton } from "@/features/player-action/ActionMenu";
import { Actions } from "@/features/player-action/actions";

const FlagList = ({ player }) => {
  if (!player?.player_id) return null;

  return (
    <Stack direction="row" alignItems="center" spacing={0.5}>
      <ActionIconButton
        action={Actions.AddFlag}
        recipients={[player]}
        sx={{ fontSize: "1em", opacity: 0.35 }}
      />
      {player.flags?.map(({ id, flag, comment }) => (
        <Stack direction="row" alignItems="center" spacing={1} key={id}>
          <ActionIconButton
            action={Actions.RemoveFlag}
            recipients={[player]}
            params={{ flag_id: id, flag }}
            icon={
              <Icon sx={{ fontSize: "1em" }}>
                <Emoji emoji={flag} />
              </Icon>
            }
            label={comment}
          />
        </Stack>
      ))}
    </Stack>
  );
};

export default FlagList;
