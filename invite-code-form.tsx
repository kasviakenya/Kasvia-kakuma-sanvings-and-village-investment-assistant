import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyInvitationCode } from "@/lib/invitations.functions";

export function InviteCodeForm() {
  const verify = useServerFn(verifyInvitationCode);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await verify({ data: { code } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCode("");
      setMessage(
        `Code accepted for ${result.groupName}. Your access starts once the group Administrator approves it${result.adminNotified ? " — they have been emailed" : ""}.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The code could not be checked. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      <Label htmlFor="invite-code" className="flex items-center gap-2">
        <KeyRound className="size-4" /> Have a registration code?
      </Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="invite-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="ABCDE-23456"
          autoComplete="one-time-code"
          maxLength={40}
          required
        />
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Checking…" : "Verify code"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {message || "Enter the one-time code from your invitation email. It is not a password."}
      </p>
    </form>
  );
}
