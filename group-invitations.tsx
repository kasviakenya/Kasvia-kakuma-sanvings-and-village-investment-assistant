import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  Globe2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  draftGroupInvitationEmail,
  getGroupEmailReadiness,
  sendGroupInvitationEmail,
} from "@/lib/invitations.functions";
import type { KasviaRole } from "@/lib/kasvia";

const roleNames: Record<KasviaRole, string> = {
  admin: "Administrator",
  treasurer: "Treasurer",
  secretary: "Secretary",
};

type InvitationDetails = {
  fullName: string;
  email: string;
  role: KasviaRole;
  welcomeDetails: string;
};

type EmailDraft = { subject: string; body: string };

type Readiness = { ready: boolean; senderEmail: string | null; error: string | null };

const emptyDetails: InvitationDetails = {
  fullName: "",
  email: "",
  role: "treasurer",
  welcomeDetails: "",
};

export function GroupInvitations({
  groupId,
  groupName,
  onChanged,
}: {
  groupId: string;
  groupName: string;
  onChanged: () => Promise<void>;
}) {
  const [details, setDetails] = useState<InvitationDetails>(emptyDetails);
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [invitations, setInvitations] = useState<Tables<"group_invites">[]>([]);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [busy, setBusy] = useState<"draft" | "send" | "readiness" | "review" | null>(null);
  const [error, setError] = useState("");

  const draftEmail = useServerFn(draftGroupInvitationEmail);
  const sendEmail = useServerFn(sendGroupInvitationEmail);
  const checkEmailReadiness = useServerFn(getGroupEmailReadiness);

  const loadInvitations = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("group_invites")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });
    if (loadError) toast.error(loadError.message);
    else setInvitations(data ?? []);
  }, [groupId]);

  const checkReadiness = useCallback(async () => {
    setBusy("readiness");
    try {
      const result = await checkEmailReadiness({ data: { groupId } });
      setReadiness(result);
    } catch (readinessError) {
      setReadiness({
        ready: false,
        senderEmail: null,
        error:
          readinessError instanceof Error
            ? readinessError.message
            : "Email readiness could not be checked.",
      });
    } finally {
      setBusy(null);
    }
  }, [checkEmailReadiness, groupId]);

  useEffect(() => {
    setDraft(null);
    setDetails(emptyDetails);
    setError("");
    void loadInvitations();
    void checkReadiness();
  }, [loadInvitations, checkReadiness]);

  function updateDetails<Key extends keyof InvitationDetails>(
    key: Key,
    value: InvitationDetails[Key],
  ) {
    setDetails((current) => ({ ...current, [key]: value }));
    setDraft(null);
    setError("");
  }

  async function createDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("draft");
    setError("");
    try {
      const result = await draftEmail({ data: { groupId, ...details } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDraft(result.draft);
      toast.success("Draft ready. Review and edit it before sending.");
    } catch (draftError) {
      setError(
        draftError instanceof Error
          ? draftError.message
          : "The draft could not be created. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function sendInvitation() {
    if (!draft) return;
    setBusy("send");
    setError("");
    try {
      const result = await sendEmail({ data: { groupId, ...details, ...draft } });
      if (!result.ok) {
        setError(result.error);
        if (result.invitationCreated) {
          await loadInvitations();
          await onChanged();
        }
        return;
      }
      toast.success(`Registration email sent to ${details.email}.`);
      if (result.warning) toast.warning(result.warning);

      setDetails(emptyDetails);
      setDraft(null);
      setReadiness({ ready: true, senderEmail: result.senderEmail, error: null });
      await Promise.all([loadInvitations(), onChanged()]);
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "The invitation could not be sent. Your draft is still here.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function review(invitationId: string, approve: boolean) {
    setBusy("review");
    const { error: reviewError } = await supabase.rpc("review_group_invite", {
      _invitation_id: invitationId,
      _approve: approve,
    });
    setBusy(null);
    if (reviewError) {
      toast.error(reviewError.message);
      return;
    }
    toast.success(approve ? "Access approved." : "Request rejected.");
    await Promise.all([loadInvitations(), onChanged()]);
  }

  async function cancel(invitationId: string) {
    setBusy("review");
    const { error: cancelError } = await supabase.rpc("cancel_group_invite", {
      _invitation_id: invitationId,
    });
    setBusy(null);
    if (cancelError) {
      toast.error(cancelError.message);
      return;
    }
    toast.success("Invitation cancelled. Its code no longer works.");
    await loadInvitations();
  }

  return (
    <div className="invitation-workspace">
      <div className="invitation-layout">
        <section className="invitation-card" aria-labelledby="invitation-form-title">
          <div className="invitation-card-heading">
            <span className="invitation-card-icon">
              <Mail className="size-5" />
            </span>
            <div>
              <span className="eyebrow">NEW OFFICER INVITATION</span>
              <h3 id="invitation-form-title">Register someone to {groupName}</h3>
              <p>
                Add their details, then let KASVIA prepare a professional email for your review.
              </p>
            </div>
          </div>

          <form className="invitation-form" onSubmit={(event) => void createDraft(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="invite-full-name">Full name</Label>
                <Input
                  id="invite-full-name"
                  value={details.fullName}
                  onChange={(event) => updateDetails("fullName", event.target.value)}
                  placeholder="e.g. Amina Ekiru"
                  autoComplete="name"
                  maxLength={120}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-email">Email address</Label>
                <Input
                  id="invite-email"
                  type="email"
                  value={details.email}
                  onChange={(event) => updateDetails("email", event.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-role">Assigned group role</Label>
              <Select
                value={details.role}
                onValueChange={(value) => updateDetails("role", value as KasviaRole)}
              >
                <SelectTrigger id="invite-role" className="kasvia-select-trigger">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="treasurer">Treasurer</SelectItem>
                  <SelectItem value="secretary">Secretary</SelectItem>
                  <SelectItem value="admin">Administrator</SelectItem>
                </SelectContent>
              </Select>
              <p className="field-help">
                The email includes a one-time code. Access starts only after the code is verified
                and you approve.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-welcome">
                Welcome details{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="invite-welcome"
                value={details.welcomeDetails}
                onChange={(event) => updateDetails("welcomeDetails", event.target.value)}
                placeholder="Add a personal welcome, meeting information or anything they should know."
                maxLength={2000}
                rows={4}
              />
            </div>
            <Button type="submit" disabled={busy !== null}>
              <Sparkles className="size-4" />
              {busy === "draft"
                ? "Writing your draft…"
                : draft
                  ? "Draft again"
                  : "Draft registration email"}
            </Button>
          </form>
        </section>

        <aside className="sender-card" aria-labelledby="sender-readiness-title">
          <div className="sender-card-heading">
            <div>
              <span className="eyebrow">SENDER READINESS</span>
              <h3 id="sender-readiness-title">Registration email setup</h3>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Check email readiness again"
              onClick={() => void checkReadiness()}
              disabled={busy !== null}
            >
              <RefreshCw className={busy === "readiness" ? "size-4 animate-spin" : "size-4"} />
            </Button>
          </div>

          <div className={`sender-status ${readiness?.ready ? "is-ready" : ""}`} role="status">
            {readiness?.ready ? (
              <CheckCircle2 className="size-5" />
            ) : (
              <CircleAlert className="size-5" />
            )}
            <div>
              <b>
                {readiness?.ready
                  ? "Ready to send with Gmail"
                  : busy === "readiness"
                    ? "Checking Gmail…"
                    : "Gmail needs attention"}
              </b>
              <p>
                {readiness?.ready
                  ? readiness.senderEmail
                  : (readiness?.error ?? "Checking the connected sender…")}
              </p>
            </div>
          </div>

          <div className="sender-domain-heading">
            <Globe2 className="size-4" />
            <div>
              <b>Custom sender-domain checklist</b>
              <span>Optional for Gmail · required for an address at your own domain</span>
            </div>
          </div>
          <ol className="sender-checklist">
            <li>
              <span>1</span>
              <div>
                <b>Add your domain</b>
                <p>
                  In Lovable, open <strong>More → Emails</strong> and start email setup with a
                  domain you own.
                </p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <b>Update its DNS records</b>
                <p>
                  Copy the records shown in Email setup to your domain registrar or DNS provider.
                </p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <b>Wait for verification</b>
                <p>
                  DNS changes can take up to 72 hours. The status updates automatically in More →
                  Emails.
                </p>
              </div>
            </li>
            <li>
              <span>4</span>
              <div>
                <b>Confirm Active and send a test</b>
                <p>
                  Use Send test in More → Emails. Keep the DNS records in place to prevent delivery
                  interruptions.
                </p>
              </div>
            </li>
          </ol>
          <p className="sender-note">
            <ShieldCheck className="size-4" /> A personal Gmail address cannot be verified as a
            custom domain, but it can send these invitations through the connected Gmail account.
          </p>
        </aside>
      </div>

      {error ? (
        <div className="invitation-error" role="alert">
          <CircleAlert className="size-5" />
          <p>{error}</p>
        </div>
      ) : null}

      {draft ? (
        <section className="email-preview" aria-labelledby="email-preview-title">
          <div className="email-preview-heading">
            <div>
              <span className="eyebrow">REVIEW BEFORE SENDING</span>
              <h3 id="email-preview-title">Your editable registration email</h3>
              <p>Nothing is sent until you select “Send registration email”.</p>
            </div>
            <span className="preview-recipient">
              <AtSign className="size-4" /> {details.email}
            </span>
          </div>
          <div className="email-preview-fields">
            <div className="space-y-2">
              <Label htmlFor="invite-subject">Subject</Label>
              <Input
                id="invite-subject"
                value={draft.subject}
                onChange={(event) =>
                  setDraft((current) =>
                    current ? { ...current, subject: event.target.value } : current,
                  )
                }
                maxLength={160}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-body">Email message</Label>
              <Textarea
                id="invite-body"
                className="email-body-input"
                value={draft.body}
                onChange={(event) =>
                  setDraft((current) =>
                    current ? { ...current, body: event.target.value } : current,
                  )
                }
                maxLength={12000}
                rows={14}
                required
              />
            </div>
          </div>
          <div className="email-preview-actions">
            <p>
              <Check className="size-4" /> Review the recipient, role and message carefully.
            </p>
            <Button
              onClick={() => void sendInvitation()}
              disabled={
                busy !== null ||
                !readiness?.ready ||
                draft.subject.trim().length < 5 ||
                draft.body.trim().length < 40
              }
            >
              <Send className="size-4" /> {busy === "send" ? "Sending…" : "Send registration email"}
            </Button>
          </div>
        </section>
      ) : null}

      <section className="invitation-history" aria-labelledby="invitation-history-title">
        <div className="invitation-history-heading">
          <div>
            <span className="eyebrow">INVITATION RECORD</span>
            <h3 id="invitation-history-title">Officer invitations</h3>
          </div>
          <span>
            {invitations.length} {invitations.length === 1 ? "invitation" : "invitations"}
          </span>
        </div>
        {invitations.length ? (
          <div className="invitation-list">
            {invitations.map((invitation) => (
              <div className="invitation-row" key={invitation.id}>
                <span className="invitation-avatar">
                  {invitation.full_name.slice(0, 1).toUpperCase()}
                </span>
                <div className="invitation-person">
                  <b>{invitation.full_name}</b>
                  <span>{invitation.email}</span>
                </div>
                <span className="invitation-role">
                  {roleNames[invitation.role as KasviaRole] ?? invitation.role}
                </span>
                <div className="invitation-state">
                  <span
                    className={`invitation-state-dot ${invitation.status === "accepted" ? "accepted" : invitation.status === "awaiting_approval" || invitation.sent_at ? "sent" : ""}`}
                  />
                  {invitationStateLabel(invitation)}
                </div>
                {invitation.status === "awaiting_approval" || invitation.status === "pending" ? (
                  <div className="invitation-actions">
                    {invitation.status === "awaiting_approval" ? (
                      <>
                        <Button
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => void review(invitation.id, true)}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy !== null}
                          onClick={() => void review(invitation.id, false)}
                        >
                          Reject
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() => void cancel(invitation.id)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                ) : null}
                <span className="invitation-date">
                  {new Date(invitation.created_at).toLocaleDateString("en-KE", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="invitation-empty">
            <Mail className="size-5" />
            <p>No officer invitations yet. Draft the first one above.</p>
            <ArrowRight className="size-4" />
          </div>
        )}
      </section>

      <p className="invitation-privacy">
        <ExternalLink className="size-4" /> Each email carries a one-time registration code. The
        person signs in with the invited email, enters the code, and gets access only after an
        Administrator approves it.
      </p>
    </div>
  );
}

function invitationStateLabel(invitation: Tables<"group_invites">) {
  if (invitation.status === "accepted") return "Approved · access active";
  if (invitation.status === "rejected") return "Rejected or cancelled";
  if (invitation.status === "awaiting_approval") return "Code verified · waiting for your approval";
  if (!invitation.code_hash) return "Code locked · send a new invitation";
  return invitation.sent_at ? "Email sent · waiting for code" : "Saved · email not sent";
}
