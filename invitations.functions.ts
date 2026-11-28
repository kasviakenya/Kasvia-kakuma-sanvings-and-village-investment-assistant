import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { generateInviteCode, hashInviteCode, isWellFormedInviteCode } from "@/lib/invite-code";

const GMAIL_GATEWAY_URL = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";

const invitationDetailsSchema = z.object({
  groupId: z.string().uuid(),
  fullName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  role: z.enum(["admin", "treasurer", "secretary"]),
  welcomeDetails: z.string().trim().max(2000),
});

const sendInvitationSchema = invitationDetailsSchema.extend({
  subject: z.string().trim().min(5).max(160),
  body: z.string().trim().min(40).max(12000),
});

const draftSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  body: z.string().trim().min(40).max(12000),
});

const gmailProfileSchema = z.object({ emailAddress: z.string().email() });
const gmailSentSchema = z.object({ id: z.string().min(1) });

const roleNames = {
  admin: "Administrator",
  treasurer: "Treasurer",
  secretary: "Secretary",
} as const;

type GmailCredentials = { lovableKey: string; gmailKey: string };

function gmailCredentials(): GmailCredentials | null {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const gmailKey = process.env["GOOGLE_MAIL_API_KEY"];
  return lovableKey && gmailKey ? { lovableKey, gmailKey } : null;
}

function gmailFetch(path: string, credentials: GmailCredentials, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${credentials.lovableKey}`);
  headers.set("X-Connection-Api-Key", credentials.gmailKey);
  return fetch(`${GMAIL_GATEWAY_URL}${path}`, { ...init, headers, redirect: "manual" });
}

async function providerError(response: Response, action: string) {
  const body = await response.text();
  console.error(`Gmail ${action} failed [${response.status}]: ${body}`);
  return `Gmail could not ${action} (status ${response.status}): ${body.slice(0, 1200)}`;
}

async function requireAdministrator(supabase: SupabaseClient<Database>, groupId: string) {
  const { data, error } = await supabase.rpc("can_group_action", {
    _group_id: groupId,
    _action: "users_manage",
  });
  if (error || data !== true)
    throw new Error("Only a group Administrator can manage registration emails.");
}

function requestOrigin() {
  const origin = getRequestHeader("origin");
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

function base64(value: string) {
  return btoa(
    Array.from(new TextEncoder().encode(value), (byte) => String.fromCharCode(byte)).join(""),
  );
}

function encodedHeader(value: string) {
  const safeValue = value.replace(/[\r\n]+/g, " ").trim();
  return /^[\x00-\x7F]*$/.test(safeValue) ? safeValue : `=?UTF-8?B?${base64(safeValue)}?=`;
}

function createRawEmail(to: string, from: string, subject: string, body: string) {
  const message = [
    `To: ${to}`,
    `From: KASVIA Group Accounts <${from}>`,
    `Subject: ${encodedHeader(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    body.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"),
  ].join("\r\n");
  return base64(message).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function gatewayErrorMessage(error: GatewayError) {
  if (error.code === "rate_limited")
    return "The drafting service is busy. Please wait a moment and try again.";
  if (error.code === "payment_required")
    return "AI drafting is unavailable until workspace credits are restored.";
  if (error.code === "permission_denied")
    return "AI drafting is not currently permitted for this workspace.";
  return "The email draft could not be created. Your details are still here; please try again.";
}

export const getGroupEmailReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ groupId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await requireAdministrator(context.supabase, data.groupId);
    const credentials = gmailCredentials();
    if (!credentials) {
      return { ready: false, senderEmail: null, error: "Gmail is not connected to this project." };
    }

    try {
      const response = await gmailFetch("/users/me/profile", credentials);
      if (!response.ok) {
        return {
          ready: false,
          senderEmail: null,
          error: await providerError(response, "check the connected account"),
        };
      }
      const profile = gmailProfileSchema.parse(await response.json());
      return { ready: true, senderEmail: profile.emailAddress, error: null };
    } catch (error) {
      console.error("Gmail readiness check failed", error);
      return {
        ready: false,
        senderEmail: null,
        error: "The Gmail account could not be reached. Check the connection and try again.",
      };
    }
  });

export const draftGroupInvitationEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => invitationDetailsSchema.parse(data))
  .handler(async ({ data, context }) => {
    await requireAdministrator(context.supabase, data.groupId);
    const [{ data: group, error: groupError }, { data: administratorProfile }] = await Promise.all([
      context.supabase.from("groups").select("name, location").eq("id", data.groupId).single(),
      context.supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    if (groupError || !group)
      return { ok: false as const, error: "The group details could not be loaded." };
    const administratorName = administratorProfile?.display_name?.trim() || "Group Administrator";

    const origin = requestOrigin();
    const registrationInstructions = origin
      ? `Include this registration link once in the email: ${origin}`
      : "Tell the recipient to open KASVIA and register with this email address.";

    try {
      const result = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "You write concise, warm and professional registration emails for KASVIA, a community savings-group records platform. Return only the requested structured subject and plain-text body. Never invent passwords, account credentials, fees, benefits or legal commitments. Do not claim the recipient already has access; explain that they sign in normally, verify the one-time invitation code appended by KASVIA, and wait for Administrator approval. The code is not a password. Never invent or include a code; KASVIA appends it at send time. Include a polite greeting, the assigned role, any supplied welcome details, clear next steps for both new and existing users, and a professional sign-off from the group Administrator. Do not use markdown, emojis or HTML.",
        input: `Draft a registration invitation email using these details. Return JSON with subject and body.\nRecipient name: ${data.fullName}\nRecipient email: ${data.email}\nGroup: ${group.name}\nGroup location: ${group.location || "Not supplied"}\nAssigned role: ${roleNames[data.role]}\nAdministrator: ${administratorName}\nWelcome details: ${data.welcomeDetails || "No additional details supplied"}\n${registrationInstructions}`,
        text: {
          format: {
            type: "json_schema",
            name: "kasvia_registration_email",
            strict: true,
            schema: {
              type: "object",
              properties: {
                subject: { type: "string", description: "A concise professional email subject" },
                body: { type: "string", description: "The complete plain-text email body" },
              },
              required: ["subject", "body"],
              additionalProperties: false,
            },
          },
        },
      });

      let output = "";
      let refusal = "";
      for (const item of result.output) {
        if (item.type !== "message") continue;
        for (const content of item.content) {
          if (content.type === "output_text") output += content.text;
          if (content.type === "refusal") refusal += content.refusal;
        }
      }
      if (refusal)
        return {
          ok: false as const,
          error: "The drafting service declined this request. Review the details and try again.",
        };
      const draft = draftSchema.parse(JSON.parse(output));
      return { ok: true as const, draft };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Invitation draft failed", { code: error.code, ids: error.ids });
        return { ok: false as const, error: gatewayErrorMessage(error) };
      }
      console.error("Invitation draft response could not be read", error);
      return {
        ok: false as const,
        error: "The draft response was incomplete. Your details are still here; please try again.",
      };
    }
  });

export const sendGroupInvitationEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => sendInvitationSchema.parse(data))
  .handler(async ({ data, context }) => {
    await requireAdministrator(context.supabase, data.groupId);
    const code = generateInviteCode();
    const { data: invitationId, error: invitationError } = await context.supabase.rpc(
      "create_group_invitation_with_code",
      {
        _group_id: data.groupId,
        _email: data.email,
        _full_name: data.fullName,
        _role: data.role,
        _welcome_details: data.welcomeDetails,
        _code_hash: await hashInviteCode(code),
      },
    );
    if (invitationError || !invitationId) {
      return {
        ok: false as const,
        invitationCreated: false,
        deliveryConfirmed: false,
        error: invitationError?.message ?? "The invitation could not be saved.",
      };
    }
    const invitation = { invitation_id: invitationId, status: "pending" as const };
    const origin = requestOrigin();
    const bodyWithCode = `${data.body}\n\n----------------------------------------\nYour one-time registration code: ${code}\n\nThis is not a password. Sign in or create your KASVIA account with ${data.email}${origin ? ` at ${origin}` : ""}, then enter this code. Your ${roleNames[data.role]} access starts after the group Administrator approves it. The code expires in 14 days and can only be used once.\n----------------------------------------`;

    const credentials = gmailCredentials();
    if (!credentials) {
      return {
        ok: false as const,
        invitationCreated: true,
        deliveryConfirmed: false,
        error:
          "The invitation was saved, but Gmail is not connected. Connect Gmail before sending the email.",
      };
    }

    try {
      const profileResponse = await gmailFetch("/users/me/profile", credentials);
      if (!profileResponse.ok) {
        return {
          ok: false as const,
          invitationCreated: true,
          deliveryConfirmed: false,
          error: `The invitation was saved. ${await providerError(profileResponse, "check the connected account")}`,
        };
      }
      const profile = gmailProfileSchema.parse(await profileResponse.json());
      const sendResponse = await gmailFetch("/users/me/messages/send", credentials, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw: createRawEmail(data.email, profile.emailAddress, data.subject, bodyWithCode),
        }),
      });
      if (!sendResponse.ok) {
        return {
          ok: false as const,
          invitationCreated: true,
          deliveryConfirmed: false,
          error: `The invitation was saved. ${await providerError(sendResponse, "send the email")}`,
        };
      }
      const sent = gmailSentSchema.parse(await sendResponse.json());
      const { error: deliveryError } = await context.supabase.rpc("mark_group_invitation_sent", {
        _invitation_id: invitation.invitation_id,
        _gmail_message_id: sent.id,
      });
      if (deliveryError)
        console.error("Invitation sent but delivery status was not saved", deliveryError);
      return {
        ok: true as const,
        invitationCreated: true,
        deliveryConfirmed: true,
        invitationStatus: invitation.status,
        senderEmail: profile.emailAddress,
        warning: deliveryError
          ? "The email was sent, but its delivery timestamp could not be saved."
          : null,
      };
    } catch (error) {
      console.error("Gmail invitation delivery was not confirmed", error);
      return {
        ok: false as const,
        invitationCreated: true,
        deliveryConfirmed: false,
        error:
          "The invitation was saved, but Gmail did not confirm delivery. Check the Gmail Sent folder before trying again to avoid a duplicate email.",
      };
    }
  });

export const verifyInvitationCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ code: z.string().trim().min(1).max(40) }).parse(data))
  .handler(async ({ data, context }) => {
    if (!isWellFormedInviteCode(data.code))
      return {
        ok: false as const,
        error: "Check the code: it has 10 letters and numbers, like ABCDE-23456.",
      };
    // Privileged verification binds the identity to the validated bearer, never browser input.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("verify_group_invite_code", {
      _code_hash: await hashInviteCode(data.code),
      _user_id: context.userId,
    });
    if (error) return { ok: false as const, error: error.message };
    const failure = z.object({ error: z.string() }).safeParse(result);
    if (failure.success) return { ok: false as const, error: failure.data.error };
    const verified = z
      .object({
        group_name: z.string(),
        full_name: z.string(),
        role: z.enum(["admin", "treasurer", "secretary"]),
        admin_email: z.string().nullable(),
      })
      .parse(result);

    let adminNotified = false;
    const credentials = gmailCredentials();
    if (credentials && verified.admin_email) {
      try {
        const profileResponse = await gmailFetch("/users/me/profile", credentials);
        if (profileResponse.ok) {
          const profile = gmailProfileSchema.parse(await profileResponse.json());
          const origin = requestOrigin();
          const body = `Hello,\n\n${verified.full_name} has verified their registration code for ${verified.group_name} and is waiting for your approval as ${roleNames[verified.role]}.\n\nOpen KASVIA${origin ? ` (${origin})` : ""}, go to People & roles, and approve or reject the request. They have no access until you approve.\n\nKASVIA Group Accounts`;
          const sendResponse = await gmailFetch("/users/me/messages/send", credentials, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              raw: createRawEmail(
                verified.admin_email,
                profile.emailAddress,
                `Approval needed: ${verified.full_name} for ${verified.group_name}`,
                body,
              ),
            }),
          });
          adminNotified = sendResponse.ok;
          if (!sendResponse.ok) await providerError(sendResponse, "send the approval notice");
        } else await providerError(profileResponse, "check the connected account");
      } catch (notifyError) {
        console.error("Approval notice failed", notifyError);
      }
    }
    return {
      ok: true as const,
      groupName: verified.group_name,
      role: verified.role,
      adminNotified,
    };
  });
