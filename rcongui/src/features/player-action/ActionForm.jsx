import { Button, Stack } from "@mui/material";
import { useForm } from "react-hook-form";
import { BadgeList } from "./BadgeList";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import PlayerSearchField from "@/components/form/custom/PlayerSearchField";
import { useRefreshFlags } from "./useRefreshFlags";

const ACTION_STATUS = {
  default: "default",
  pending: "warning",
  error: "error",
  success: "success",
};

const initRecipients = (recipients) =>
  recipients
    .filter((player) => player?.player_id || player?.profile?.player_id)
    .map((recipient) => {
      const profile = recipient.profile ?? recipient;
      const player_id = recipient.player_id ?? profile.player_id;
      const name =
        recipient.name ??
        profile.names?.[0]?.name ??
        profile.soldier?.name ??
        profile.account?.name;
      const displayName = String(name || player_id)
        .replace(/^\[[^\]]*\]/, "")
        .trim();
      const label =
        displayName.length > 8 ? displayName.slice(0, 8) + "..." : displayName;
      return {
        recipient: { ...recipient, player_id, name },
        status: recipient.status ?? ACTION_STATUS.default,
        label,
      };
    });

export const ActionForm = ({ state: actionState, actionHandlers }) => {
  const {
    handleSubmit,
    formState: { errors },
    ...formProps
  } = useForm({
    // to make the text inputs detect any change when calling
    // setValue from the react-hook-form
    defaultValues: {
      message: "",
      reason: "",
    },
  });
  const { recipients, action, params } = actionState;
  const { submitRef, closeDialog, setLoading, setError } = actionHandlers;
  const [recipientStates, setRecipientStates] = useState(() =>
    initRecipients(recipients)
  );
  const closeDialogTimeoutRef = useRef(null);
  const queryClient = useQueryClient();
  const refreshFlags = useRefreshFlags();

  useEffect(() => {
    setRecipientStates(initRecipients(recipients));
  }, [recipients]);

  useEffect(() => {
    return () => clearTimeout(closeDialogTimeoutRef.current);
  }, []);

  const onSubmit = async (data) => {
    if (!recipientStates.length) return;
    setLoading(true);
    setError(null);
    setRecipientStates((prev) =>
      prev.map((state) => ({ ...state, status: ACTION_STATUS.pending }))
    );

    const requests = recipientStates.map(async ({ recipient }) => {
      const response = await action.execute({
        player_name: recipient.name,
        player_id: recipient.player_id,
        ...data,
        ...params,
      });
      const result = await response.json();
      if (!response.ok || result.failed) {
        throw new Error(result.error || response.statusText);
      }
      queryClient.invalidateQueries({
        queryKey: ["player", "profile", recipient.player_id],
      });
      return result.command;
    });

    const responses = await Promise.allSettled(requests);
    const successfulIds = new Set();
    let flagsChanged = false;
    responses.forEach((response, index) => {
      if (response.status === "rejected") {
        setError(response.reason);
        return;
      }
      successfulIds.add(recipientStates[index].recipient.player_id);
      if (
        response.value === "flag_player" ||
        response.value === "unflag_player"
      ) {
        flagsChanged = true;
      }
    });
    setRecipientStates((prev) =>
      prev.map((state) => ({
        ...state,
        status: successfulIds.has(state.recipient.player_id)
          ? ACTION_STATUS.success
          : ACTION_STATUS.error,
      }))
    );

    if (flagsChanged) refreshFlags();
    if (responses.every((response) => response.status === "fulfilled")) {
      closeDialogTimeoutRef.current = setTimeout(closeDialog, 1000);
    } else {
      setLoading(false);
    }
  };

  const handleDeleteRecipient = (player) => {
    setRecipientStates((prev) =>
      prev.filter((label) => label.recipient.player_id !== player.player_id)
    );
  };

  const handleAddRecipient = (player) => {
    if (
      !recipientStates.some(
        (label) => label.recipient.player_id === player.player_id
      )
    ) {
      setRecipientStates((prev) => {
        return [...prev, ...initRecipients([player])];
      });
    }
  };

  const ActionFields = action.component;

  return (
    <Stack spacing={1}>
      <BadgeList
        recipients={recipientStates}
        onDelete={handleDeleteRecipient}
      />
      {recipients.length === 0 && (
        <PlayerSearchField onSelect={handleAddRecipient} />
      )}
      <form onSubmit={handleSubmit(onSubmit)}>
        <ActionFields errors={errors} {...formProps} {...actionState} />
        <Button
          ref={submitRef}
          type="submit"
          sx={{ display: submitRef && "none" }}
          disabled={!recipientStates || recipientStates.length === 0}
        >
          Submit
        </Button>
      </form>
    </Stack>
  );
};
