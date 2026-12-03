"use client";

import { useActionState } from "react";

import { createSquad } from "@/app/squad/actions";
import { Button } from "@/components/ui/button";

/** Start a squad: a name, then the squad page with its invite link. */
export function SquadForm() {
  const [state, action, pending] = useActionState(createSquad, undefined);
  return (
    <form action={action} className="grid gap-2">
      <label className="grid gap-1 text-sm">
        Squad name
        <input
          name="name"
          minLength={2}
          maxLength={30}
          required
          placeholder="e.g. Office Five-a-side"
          className="h-11 rounded-lg border bg-background px-3 text-base"
        />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="justify-self-start">
        Start a squad
      </Button>
    </form>
  );
}
