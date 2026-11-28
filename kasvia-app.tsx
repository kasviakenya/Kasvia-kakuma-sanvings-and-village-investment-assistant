import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  CircleUserRound,
  ClipboardList,
  CloudDownload,
  Download,
  HandCoins,
  HeartHandshake,
  Landmark,
  LogOut,
  Menu,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";

import kasviaMark from "@/assets/kasvia-mark.png.asset.json";
import { GroupInvitations } from "@/components/group-invitations";
import { GroupRules } from "@/components/group-rules";
import { InviteCodeForm } from "@/components/invite-code-form";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  calculateExpectedCash,
  calculateLoanInterest,
  isLastAdministrator,
  formatKES,
  makeRecordId,
  roleCan,
  splitRepayment,
  todayISO,
  type KasviaRole,
} from "@/lib/kasvia";

type Group = Tables<"groups">;
type Member = Tables<"members">;
type Savings = Tables<"savings">;
type Share = Tables<"shares">;
type Loan = Tables<"loans">;
type Repayment = Tables<"repayments">;
type Fine = Tables<"fines">;
type Welfare = Tables<"welfare">;
type Expense = Tables<"expenses">;
type Meeting = Tables<"meetings">;
type Cycle = Tables<"cycles">;
type AuditRow = Tables<"audit_logs">;
type AlertRow = Tables<"alerts">;
type RoleRow = Tables<"user_roles">;

type AppPage =
  | "overview"
  | "members"
  | "savings"
  | "loans"
  | "repayments"
  | "funds"
  | "cash"
  | "meetings"
  | "reports"
  | "cycles"
  | "people"
  | "rules"
  | "settings"
  | "audit"
  | "backup";
type AppData = {
  members: Member[];
  savings: Savings[];
  shares: Share[];
  loans: Loan[];
  repayments: Repayment[];
  fines: Fine[];
  welfare: Welfare[];
  expenses: Expense[];
  meetings: Meeting[];
  cycles: Cycle[];
  audit: AuditRow[];
  alerts: AlertRow[];
  roles: RoleRow[];
};
type ModalContent = {
  title: string;
  description?: string;
  children: ReactNode;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
} | null;
type ActiveGroup = Group & { current_cycle_id: string | null };

const emptyData: AppData = {
  members: [],
  savings: [],
  shares: [],
  loans: [],
  repayments: [],
  fines: [],
  welfare: [],
  expenses: [],
  meetings: [],
  cycles: [],
  audit: [],
  alerts: [],
  roles: [],
};

const pageInfo: Record<AppPage, { title: string; eyebrow: string; icon: typeof Activity }> = {
  overview: { title: "Group overview", eyebrow: "Today at a glance", icon: Activity },
  members: { title: "Member register", eyebrow: "People in your group", icon: Users },
  savings: { title: "Savings & shares", eyebrow: "Member contributions", icon: Wallet },
  loans: { title: "Loans", eyebrow: "Applications & balances", icon: HandCoins },
  repayments: { title: "Repayments", eyebrow: "Loan payment history", icon: Receipt },
  funds: { title: "Group funds", eyebrow: "Fines, welfare & expenses", icon: Landmark },
  cash: { title: "Cash reconciliation", eyebrow: "Cash flow & balances", icon: Banknote },
  meetings: { title: "Meetings", eyebrow: "Attendance & minutes", icon: CalendarDays },
  reports: { title: "Reports", eyebrow: "Group records & totals", icon: BarChart3 },
  cycles: { title: "VSL cycles", eyebrow: "Savings periods", icon: Activity },
  people: { title: "People & roles", eyebrow: "Group access", icon: ShieldCheck },
  rules: { title: "Group rules", eyebrow: "Constitution & by-laws", icon: ScrollText },
  settings: { title: "Group settings", eyebrow: "Rules & your profile", icon: Settings2 },
  audit: { title: "Activity history", eyebrow: "Administrative record", icon: ClipboardList },
  backup: { title: "Backup & export", eyebrow: "Group data archive", icon: CloudDownload },
};

const navGroups: { label: string; pages: AppPage[] }[] = [
  {
    label: "Group",
    pages: ["overview", "members", "savings", "loans", "repayments", "funds", "cash"],
  },
  { label: "Records", pages: ["meetings", "reports", "cycles", "rules"] },
];

const roleNames: Record<KasviaRole, string> = {
  admin: "Administrator",
  treasurer: "Treasurer",
  secretary: "Secretary",
};

function roleName(role: string) {
  return roleNames[role as KasviaRole] ?? role;
}

function InputField({
  label,
  name,
  required,
  type = "text",
  defaultValue,
  placeholder,
  min,
  step,
  autoComplete,
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
  defaultValue?: string | number | undefined;
  placeholder?: string;
  min?: string | number;
  step?: string;
  autoComplete?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        min={min}
        step={step}
        autoComplete={autoComplete}
      />
    </div>
  );
}

function SelectField({
  label,
  name,
  choices,
  required,
  defaultValue,
}: {
  label: string;
  name: string;
  choices: [string, string][];
  required?: boolean;
  defaultValue?: string | undefined;
}) {
  const normalized = choices.map(
    ([value, title]) => [value || "__none__", title] as [string, string],
  );
  const normalizedDefault = defaultValue || normalized[0]?.[0] || "__none__";
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Select name={name} defaultValue={normalizedDefault}>
        <SelectTrigger id={name} className="kasvia-select-trigger">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {normalized.map(([value, title]) => (
            <SelectItem key={value} value={value}>
              {title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function NoteField({
  label,
  name,
  defaultValue,
  placeholder,
}: {
  label: string;
  name: string;
  defaultValue?: string | undefined;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} name={name} defaultValue={defaultValue} placeholder={placeholder} />
    </div>
  );
}

function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
      <div>
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {detail ? <p className="mt-1 text-sm text-muted-foreground">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

function canManageFinance(role: KasviaRole | null | undefined) {
  return roleCan(role, "reports_financial");
}

function Amount({
  value,
  muted = false,
}: {
  value: number | string | null | undefined;
  muted?: boolean;
}) {
  return (
    <span className={muted ? "text-muted-foreground" : "font-medium tabular-nums"}>
      {formatKES(value)}
    </span>
  );
}

function StatusPill({ value }: { value: string }) {
  const tone =
    value === "Active" || value === "Approved" || value === "Open" || value === "Fully Paid"
      ? "status-positive"
      : value === "Pending" || value === "Disbursed"
        ? "status-pending"
        : value === "Rejected" ||
            value === "Defaulted" ||
            value === "Voided" ||
            value === "Deactivated"
          ? "status-negative"
          : "status-neutral";
  return (
    <span className={`status-pill ${tone}`}>
      <span />
      {value}
    </span>
  );
}

function EmptyRows({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <TableBody>
      <TableRow>
        <TableCell colSpan={columns} className="h-32 text-center text-sm text-muted-foreground">
          {children}
        </TableCell>
      </TableRow>
    </TableBody>
  );
}

function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function KasviaApp() {
  const [authLoading, setAuthLoading] = useState(true);
  const [session, setSession] =
    useState<Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]>(null);
  const [page, setPage] = useState<AppPage>("overview");
  const [group, setGroup] = useState<Group | null>(null);
  const [myGroups, setMyGroups] = useState<(RoleRow & { group?: Group | null })[]>([]);
  const [role, setRole] = useState<KasviaRole | null>(null);
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);
  const [data, setData] = useState<AppData>(emptyData);
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup" | "recover" | "reset">("signin");
  const [message, setMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [modal, setModal] = useState<ModalContent>(null);
  const [query, setQuery] = useState("");
  const [loanFilter, setLoanFilter] = useState("All");
  const [fundsTab, setFundsTab] = useState<"fines" | "welfare" | "expenses">("fines");
  const [backupCreating, setBackupCreating] = useState(false);
  const [reportType, setReportType] = useState("savings");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportReady, setReportReady] = useState(false);
  const [cashCount, setCashCount] = useState("");
  const [cashReconciled, setCashReconciled] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const user = session?.user ?? null;

  useEffect(() => {
    let alive = true;
    const initialize = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!alive) return;
      const currentSession = sessionData.session;
      setSession(currentSession);
      if (window.location.hash.includes("type=recovery")) setAuthMode("reset");
      if (currentSession) await loadMemberships(currentSession.user.id);
      if (alive) setAuthLoading(false);
    };
    void initialize();
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive || (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED"))
        return;
      setSession(nextSession);
      if (event === "SIGNED_OUT") {
        setGroup(null);
        setRole(null);
        setData(emptyData);
        setMyGroups([]);
        setPage("overview");
      }
      if (nextSession) void loadMemberships(nextSession.user.id);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function loadMemberships(userId: string) {
    setLoading(true);
    const [{ data: profileRow }, { data: roles, error }] = await Promise.all([
      supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("user_roles")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),
    ]);
    if (error) {
      toast.error("Your group access could not be loaded. Please refresh the page.");
      setLoading(false);
      return;
    }
    if (profileRow) setProfile(profileRow);
    const rows = roles ?? [];
    const memberships = await Promise.all(
      rows.map(async (item) => {
        const { data: groupRow } = await supabase
          .from("groups")
          .select("*")
          .eq("id", item.group_id)
          .maybeSingle();
        return { ...item, group: groupRow };
      }),
    );
    setMyGroups(memberships);
    const storedId = window.localStorage.getItem("kasvia_active_group");
    const preferred =
      memberships.find((item) => item.group_id === storedId) ?? memberships[0] ?? null;
    if (preferred?.group) {
      setGroup(preferred.group);
      setRole(preferred.role as KasviaRole);
      await loadGroupData(preferred.group.id);
    } else {
      setGroup(null);
      setRole(null);
      setData(emptyData);
    }
    setLoading(false);
  }

  async function loadGroupData(groupId: string) {
    setLoading(true);
    const [
      members,
      savings,
      shares,
      loans,
      repayments,
      fines,
      welfare,
      expenses,
      meetings,
      cycles,
      audit,
      alerts,
      roles,
    ] = await Promise.all([
      supabase
        .from("members")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false }),
      supabase
        .from("savings")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("shares")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("loans")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false }),
      supabase
        .from("repayments")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("fines")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("welfare")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("expenses")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("meetings")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase
        .from("cycles")
        .select("*")
        .eq("group_id", groupId)
        .order("start_date", { ascending: false }),
      supabase
        .from("audit_logs")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: false }),
      supabase
        .from("alerts")
        .select("*")
        .eq("group_id", groupId)
        .order("date", { ascending: false }),
      supabase.from("user_roles").select("*").eq("group_id", groupId),
    ]);
    const failures = [
      members,
      savings,
      shares,
      loans,
      repayments,
      fines,
      welfare,
      expenses,
      meetings,
      cycles,
      audit,
      alerts,
      roles,
    ].filter((result) => result.error);
    if (failures.length)
      toast.error("Some group records could not be loaded. Check your access and try again.");
    setData({
      members: members.data ?? [],
      savings: savings.data ?? [],
      shares: shares.data ?? [],
      loans: loans.data ?? [],
      repayments: repayments.data ?? [],
      fines: fines.data ?? [],
      welfare: welfare.data ?? [],
      expenses: expenses.data ?? [],
      meetings: meetings.data ?? [],
      cycles: cycles.data ?? [],
      audit: audit.data ?? [],
      alerts: alerts.data ?? [],
      roles: roles.data ?? [],
    });
    setLoading(false);
  }

  async function refreshGroup() {
    if (user) await loadMemberships(user.id);
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setAuthBusy(true);
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(fields.get("password") ?? "");
    const name = String(fields.get("display_name") ?? "").trim();
    const phone = String(fields.get("phone") ?? "").trim();
    try {
      if (authMode === "signup") {
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
          throw new Error("Use at least 8 characters with a letter and a number.");
        const { data: result, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name, phone } },
        });
        if (error) throw error;
        if (result.session && result.user) {
          const { data: updated, error: profileError } = await supabase
            .from("profiles")
            .upsert({ user_id: result.user.id, display_name: name, phone })
            .select("*")
            .single();
          if (profileError) throw profileError;
          setProfile(updated);
          setSession(result.session);
          await loadMemberships(result.user.id);
        } else {
          setMessage(
            "Check your email for a confirmation link, then return here to finish setting up your group.",
          );
        }
      } else if (authMode === "signin") {
        const { data: result, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setSession(result.session);
        await loadMemberships(result.user.id);
      } else if (authMode === "recover") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setMessage("If that address has an account, password-reset instructions have been sent.");
      } else {
        if (password.length < 8) throw new Error("Choose a password with at least 8 characters.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        window.history.replaceState({}, "", window.location.pathname);
        setAuthMode("signin");
        setMessage("Your password has been updated. Sign in to continue.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign-in could not be completed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function oauthSignIn(provider: "google" | "lovable") {
    setAuthBusy(true);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error(result.error.message);
      setAuthBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.localStorage.removeItem("kasvia_active_group");
    setAuthMode("signin");
    setMessage("");
    setSession(null);
    setGroup(null);
    setRole(null);
    setData(emptyData);
    setMyGroups([]);
    setPage("overview");
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setLoading(true);
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") ?? "").trim();
    const location = String(fields.get("location") ?? "").trim();
    const { data: created, error } = await supabase.rpc("create_group_for_current_user", {
      _name: name,
      _location: location,
    });
    if (error) toast.error(error.message);
    else if (created) {
      setGroup(created);
      setRole("admin");
      setPage("overview");
      window.localStorage.setItem("kasvia_active_group", created.id);
      await loadMemberships(user.id);
      toast.success("Your group is ready. You are its Administrator.");
    }
    setLoading(false);
  }

  async function switchGroup(groupId: string) {
    const membership = myGroups.find((item) => item.group_id === groupId);
    if (!membership?.group) return;
    setGroup(membership.group);
    setRole(membership.role as KasviaRole);
    setPage("overview");
    window.localStorage.setItem("kasvia_active_group", groupId);
    await loadGroupData(groupId);
  }

  function openModal(content: ModalContent) {
    setModal(content);
  }

  function openMemberForm(member?: Member) {
    if (!roleCan(role, member ? "members_edit" : "members_create")) return;
    openModal({
      title: member ? "Update member details" : "Register a member",
      description: "Keep the group's membership register accurate.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveMember(event.currentTarget, member);
      },
      children: (
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            name="full_name"
            label="Full name"
            required
            defaultValue={member?.full_name}
          />
          <SelectField
            name="gender"
            label="Gender"
            required
            choices={[
              ["Female", "Female"],
              ["Male", "Male"],
              ["Other", "Other"],
            ]}
            defaultValue={member?.gender || "Female"}
          />
          <InputField
            name="phone"
            label="Phone number"
            required
            defaultValue={member?.phone}
            placeholder="07xx xxx xxx"
          />
          <InputField name="alt_phone" label="Alternative phone" defaultValue={member?.alt_phone} />
          <InputField
            name="dob"
            label="Date of birth"
            type="date"
            defaultValue={member?.dob ?? ""}
          />
          <InputField
            name="date_joined"
            label="Date joined"
            type="date"
            required
            defaultValue={member?.date_joined ?? todayISO()}
          />
          <InputField
            name="community"
            label="Community / location"
            defaultValue={member?.community}
          />
          <SelectField
            name="refugee_status"
            label="Community status"
            choices={[
              ["", "Not recorded"],
              ["Refugee", "Refugee"],
              ["Host community", "Host community"],
              ["Prefer not to say", "Prefer not to say"],
            ]}
            defaultValue={member?.refugee_status ?? ""}
          />
          <InputField
            name="emergency_contact"
            label="Emergency contact"
            defaultValue={member?.emergency_contact}
          />
          <InputField
            name="email"
            label="Email address"
            type="email"
            defaultValue={member?.email}
            placeholder="name@example.com"
          />
          <InputField name="next_of_kin" label="Next of kin" defaultValue={member?.next_of_kin} />
          <InputField
            name="next_of_kin_phone"
            label="Next of kin phone"
            defaultValue={member?.next_of_kin_phone}
            placeholder="07xx xxx xxx"
          />
          <div className="sm:col-span-2">
            <NoteField name="notes" label="Notes" defaultValue={member?.notes} />
          </div>
        </div>
      ),
    });
  }

  async function saveMember(form: HTMLFormElement, existing?: Member) {
    if (!group || !user) return;
    const fields = new FormData(form);
    const record = {
      group_id: group.id,
      id: existing?.id ?? makeRecordId("member"),
      full_name: String(fields.get("full_name") ?? "").trim(),
      gender: String(fields.get("gender") ?? ""),
      phone: String(fields.get("phone") ?? "").trim(),
      alt_phone: String(fields.get("alt_phone") ?? "").trim(),
      dob: String(fields.get("dob") ?? "") || null,
      community: String(fields.get("community") ?? "").trim(),
      refugee_status: String(fields.get("refugee_status") ?? ""),
      date_joined: String(fields.get("date_joined") ?? todayISO()),
      emergency_contact: String(fields.get("emergency_contact") ?? "").trim(),
      next_of_kin: String(fields.get("next_of_kin") ?? "").trim(),
      next_of_kin_phone: String(fields.get("next_of_kin_phone") ?? "").trim(),
      email: String(fields.get("email") ?? "")
        .trim()
        .toLowerCase(),
      notes: String(fields.get("notes") ?? "").trim(),
      membership_status: existing?.membership_status ?? "Active",
      created_by: existing?.created_by ?? user.id,
    };
    const { error } = existing
      ? await supabase.from("members").update(record).eq("group_id", group.id).eq("id", existing.id)
      : await supabase.from("members").insert(record);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(existing ? "Member details updated." : "Member registered.");
    setModal(null);
    await refreshGroup();
  }

  function openSavingsForm(kind: "savings" | "shares") {
    if (!roleCan(role, "savings_record")) return;
    if (!data.members.filter((member) => member.membership_status === "Active").length) {
      toast.error("Register an active member before recording savings.");
      return;
    }
    const settings = (group?.savings_settings ?? {}) as Record<string, unknown>;
    openModal({
      title: kind === "shares" ? "Record a share purchase" : "Record savings",
      description: "Financial records are retained; an Administrator can void an incorrect entry.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveSavings(event.currentTarget, kind);
      },
      children: (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="member_id"
            label="Member"
            required
            choices={[
              ["", "Select member"],
              ...data.members
                .filter((member) => member.membership_status === "Active")
                .map((member): [string, string] => [
                  member.id,
                  `${member.full_name} · ${member.id}`,
                ]),
            ]}
          />
          <InputField name="date" label="Date" type="date" required defaultValue={todayISO()} />
          {kind === "shares" ? (
            <>
              <InputField
                name="number_of_shares"
                label="Number of shares"
                type="number"
                min={1}
                required
              />
              <InputField
                name="share_value"
                label="Value per share (KSh)"
                type="number"
                min={1}
                step="0.01"
                required
                defaultValue={Number(settings["shareValue"] ?? 100)}
              />
            </>
          ) : (
            <>
              <SelectField
                name="type"
                label="Savings type"
                required
                choices={[
                  ["Regular savings", "Regular savings"],
                  ["Additional savings", "Additional savings"],
                  ["Savings adjustment", "Savings adjustment"],
                ]}
              />
              <InputField
                name="amount"
                label="Amount (KSh)"
                type="number"
                min={0}
                step="0.01"
                required
              />
            </>
          )}
          <div className="sm:col-span-2">
            <NoteField name="notes" label="Notes" />
          </div>
        </div>
      ),
    });
  }

  async function saveSavings(form: HTMLFormElement, kind: "savings" | "shares") {
    if (!group || !user) return;
    const fields = new FormData(form);
    const member = data.members.find((item) => item.id === String(fields.get("member_id")));
    if (!member) {
      toast.error("Choose a current member.");
      return;
    }
    const date = String(fields.get("date") ?? todayISO());
    let error;
    if (kind === "savings") {
      const result = await supabase
        .from("savings")
        .insert({
          group_id: group.id,
          id: makeRecordId("transaction"),
          member_id: member.id,
          member_name: member.full_name,
          type: String(fields.get("type")),
          amount: Number(fields.get("amount")),
          date,
          notes: String(fields.get("notes") ?? ""),
          created_by: user.id,
        });
      error = result.error;
    } else {
      const numberOfShares = Number(fields.get("number_of_shares"));
      const shareValue = Number(fields.get("share_value"));
      const result = await supabase
        .from("shares")
        .insert({
          group_id: group.id,
          id: makeRecordId("transaction"),
          member_id: member.id,
          member_name: member.full_name,
          number_of_shares: numberOfShares,
          share_value: shareValue,
          amount: numberOfShares * shareValue,
          date,
          created_by: user.id,
        });
      error = result.error;
    }
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(kind === "shares" ? "Share purchase recorded." : "Savings recorded.");
    setModal(null);
    await refreshGroup();
  }

  function openLoanForm() {
    if (!roleCan(role, "loans_apply")) return;
    if (!data.members.filter((member) => member.membership_status === "Active").length) {
      toast.error("Register an active member before applying for a loan.");
      return;
    }
    const settings = (group?.loan_settings ?? {}) as Record<string, unknown>;
    openModal({
      title: "New loan application",
      description: "The configured group interest method and rate are used for this application.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveLoan(event.currentTarget);
      },
      children: (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="member_id"
            label="Member"
            required
            choices={[
              ["", "Select member"],
              ...data.members
                .filter((member) => member.membership_status === "Active")
                .map((member): [string, string] => [
                  member.id,
                  `${member.full_name} · ${member.id}`,
                ]),
            ]}
          />
          <InputField
            name="application_date"
            label="Application date"
            type="date"
            required
            defaultValue={todayISO()}
          />
          <InputField
            name="amount"
            label="Requested amount (KSh)"
            type="number"
            min={1}
            step="0.01"
            required
          />
          <InputField
            name="repayment_period"
            label="Repayment period (months)"
            type="number"
            min={1}
            required
            defaultValue={Number(settings["defaultDurationMonths"] ?? 3)}
          />
          <InputField name="purpose" label="Purpose" required />
          <InputField name="guarantors" label="Guarantors" />
          <div className="sm:col-span-2">
            <NoteField name="notes" label="Notes" />
          </div>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {Number(settings["interestRate"] ?? 10)}% ·{" "}
            {String(settings["interestMethod"] ?? "Flat interest")}
          </p>
        </div>
      ),
    });
  }

  async function saveLoan(form: HTMLFormElement) {
    if (!group || !user) return;
    const fields = new FormData(form);
    const member = data.members.find((item) => item.id === String(fields.get("member_id")));
    const amount = Number(fields.get("amount"));
    const periods = Number(fields.get("repayment_period"));
    if (!member || amount <= 0 || periods <= 0) {
      toast.error("Enter a member, a positive amount and a repayment period.");
      return;
    }
    const settings = (group.loan_settings ?? {}) as Record<string, unknown>;
    const interestRate = Number(settings["interestRate"] ?? 10);
    const interestMethod = String(settings["interestMethod"] ?? "Flat interest");
    const calculation = calculateLoanInterest(amount, interestRate, interestMethod, periods);
    const { error } = await supabase
      .from("loans")
      .insert({
        group_id: group.id,
        id: makeRecordId("loan"),
        member_id: member.id,
        member_name: member.full_name,
        application_date: String(fields.get("application_date") ?? todayISO()),
        amount,
        purpose: String(fields.get("purpose") ?? "").trim(),
        repayment_period: periods,
        guarantors: String(fields.get("guarantors") ?? "").trim(),
        notes: String(fields.get("notes") ?? "").trim(),
        status: "Pending",
        interest_rate: interestRate,
        interest_method: interestMethod,
        interest_amount: calculation.interest,
        total_repayable: calculation.total,
        balance: calculation.total,
        created_by: user.id,
      });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Loan application submitted for approval.");
    setModal(null);
    await refreshGroup();
  }

  function openRepaymentForm(loanId?: string) {
    if (!roleCan(role, "repayments_record")) return;
    const activeLoans = data.loans.filter((loan) => ["Active", "Disbursed"].includes(loan.status));
    if (!activeLoans.length) {
      toast.error("There are no active loans to repay.");
      return;
    }
    openModal({
      title: "Record a loan repayment",
      description:
        "The payment is checked and split between interest and principal in one safe operation.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveRepayment(event.currentTarget);
      },
      children: (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="loan_id"
            label="Loan"
            required
            defaultValue={loanId}
            choices={[
              ["", "Select loan"],
              ...activeLoans.map((loan): [string, string] => [
                loan.id,
                `${loan.id} · ${loan.member_name} · ${formatKES(loan.balance)} remaining`,
              ]),
            ]}
          />
          <InputField
            name="date"
            label="Payment date"
            type="date"
            required
            defaultValue={todayISO()}
          />
          <InputField
            name="amount_paid"
            label="Amount paid (KSh)"
            type="number"
            min={0.01}
            step="0.01"
            required
          />
          <SelectField
            name="method"
            label="Payment method"
            required
            choices={[
              ["Cash", "Cash"],
              ["M-Pesa", "M-Pesa"],
            ]}
          />
          <InputField name="mpesa_code" label="M-Pesa transaction code" />
          <p className="text-sm text-muted-foreground sm:col-span-2">
            A payment cannot exceed the loan's current balance.
          </p>
        </div>
      ),
    });
  }

  async function saveRepayment(form: HTMLFormElement) {
    if (!group) return;
    const fields = new FormData(form);
    const amount = Number(fields.get("amount_paid"));
    const { error } = await supabase.rpc("record_group_loan_repayment", {
      _group_id: group.id,
      _loan_id: String(fields.get("loan_id")),
      _repayment_id: makeRecordId("receipt"),
      _amount_paid: amount,
      _payment_date: String(fields.get("date") ?? todayISO()),
      _method: String(fields.get("method") ?? "Cash"),
      _mpesa_code: String(fields.get("mpesa_code") ?? ""),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Repayment and loan balance updated.");
    setModal(null);
    await refreshGroup();
  }

  function openFundForm(kind: "fines" | "welfare" | "expenses") {
    const action =
      kind === "fines" ? "fines_record" : kind === "welfare" ? "welfare_record" : "expenses_record";
    if (!roleCan(role, action)) return;
    const memberChoices: [string, string][] = [
      ["", "Select member"],
      ...data.members
        .filter((member) => member.membership_status === "Active")
        .map((member): [string, string] => [member.id, `${member.full_name} · ${member.id}`]),
    ];
    const details =
      kind === "fines" ? (
        <>
          <SelectField name="member_id" label="Member" required choices={memberChoices} />
          <SelectField
            name="fine_type"
            label="Fine type"
            required
            choices={[
              ["Late attendance", "Late attendance"],
              ["Missing a meeting", "Missing a meeting"],
              ["Late loan repayment", "Late loan repayment"],
              ["Other", "Other"],
            ]}
          />
        </>
      ) : kind === "welfare" ? (
        <>
          <SelectField name="member_id" label="Member" required choices={memberChoices} />
          <SelectField
            name="type"
            label="Entry type"
            required
            choices={[
              ["Contribution", "Contribution"],
              ["Payment", "Payment"],
            ]}
          />
        </>
      ) : (
        <>
          <InputField name="description" label="Description" required />
          <SelectField
            name="category"
            label="Category"
            required
            choices={[
              ["Stationery", "Stationery"],
              ["Meeting expenses", "Meeting expenses"],
              ["Transport", "Transport"],
              ["Bank/M-Pesa charges", "Bank / M-Pesa charges"],
              ["Administrative", "Administrative"],
              ["Other", "Other"],
            ]}
          />
        </>
      );
    openModal({
      title:
        kind === "fines"
          ? "Record a fine"
          : kind === "welfare"
            ? "Record a welfare entry"
            : "Record an expense",
      onSubmit: (event) => {
        event.preventDefault();
        void saveFund(event.currentTarget, kind);
      },
      children: (
        <div className="grid gap-4 sm:grid-cols-2">
          {details}
          <InputField
            name="amount"
            label="Amount (KSh)"
            type="number"
            min={0}
            step="0.01"
            required
          />
          <InputField name="date" label="Date" type="date" required defaultValue={todayISO()} />
          {kind === "expenses" ? (
            <>
              <SelectField
                name="method"
                label="Payment method"
                choices={[
                  ["Cash", "Cash"],
                  ["M-Pesa", "M-Pesa"],
                ]}
              />
              <InputField name="authorized_by" label="Authorized by" />
            </>
          ) : null}
          <div className="sm:col-span-2">
            <NoteField
              name={kind === "fines" ? "reason" : "notes"}
              label={kind === "fines" ? "Reason" : "Notes"}
            />
          </div>
        </div>
      ),
    });
  }

  async function saveFund(form: HTMLFormElement, kind: "fines" | "welfare" | "expenses") {
    if (!group || !user) return;
    const fields = new FormData(form);
    const member = data.members.find((item) => item.id === String(fields.get("member_id")));
    const date = String(fields.get("date") ?? todayISO());
    const amount = Number(fields.get("amount"));
    const id = makeRecordId("transaction");
    let error;
    if (kind === "fines") {
      if (!member) {
        toast.error("Choose a member.");
        return;
      }
      const result = await supabase
        .from("fines")
        .insert({
          group_id: group.id,
          id,
          member_id: member.id,
          member_name: member.full_name,
          fine_type: String(fields.get("fine_type")),
          amount,
          date,
          reason: String(fields.get("reason") ?? ""),
          created_by: user.id,
        });
      error = result.error;
    } else if (kind === "welfare") {
      if (!member) {
        toast.error("Choose a member.");
        return;
      }
      const result = await supabase
        .from("welfare")
        .insert({
          group_id: group.id,
          id,
          member_id: member.id,
          member_name: member.full_name,
          type: String(fields.get("type")),
          amount,
          date,
          notes: String(fields.get("notes") ?? ""),
          created_by: user.id,
        });
      error = result.error;
    } else {
      const result = await supabase
        .from("expenses")
        .insert({
          group_id: group.id,
          id,
          description: String(fields.get("description") ?? "").trim(),
          category: String(fields.get("category")),
          amount,
          date,
          method: String(fields.get("method") ?? "Cash"),
          authorized_by: String(fields.get("authorized_by") ?? ""),
          notes: String(fields.get("notes") ?? ""),
          created_by: user.id,
        });
      error = result.error;
    }
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Record saved.");
    setModal(null);
    await refreshGroup();
  }

  function openMeetingForm() {
    if (!roleCan(role, "meetings_record")) return;
    const members = data.members.filter((member) => member.membership_status === "Active");
    openModal({
      title: "Record a meeting",
      description: "Mark attendance and save the secretary’s remarks.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveMeeting(event.currentTarget);
      },
      children: (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              name="date"
              label="Meeting date"
              type="date"
              required
              defaultValue={todayISO()}
            />
            <InputField name="location" label="Location" placeholder="Meeting place" />
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Attendance register</div>
            <div className="max-h-60 divide-y overflow-y-auto border-y border-border">
              {members.length ? (
                members.map((member) => (
                  <label key={member.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <Checkbox name="attendee" value={member.id} defaultChecked />
                    {member.full_name}
                    <span className="ml-auto text-xs text-muted-foreground">{member.id}</span>
                  </label>
                ))
              ) : (
                <p className="py-5 text-sm text-muted-foreground">
                  No active members in the register.
                </p>
              )}
            </div>
          </div>
          <NoteField name="notes" label="Secretary’s remarks / meeting notes" />
        </div>
      ),
    });
  }

  async function saveMeeting(form: HTMLFormElement) {
    if (!group || !user) return;
    const fields = new FormData(form);
    const present = fields.getAll("attendee").map(String);
    const all = data.members
      .filter((member) => member.membership_status === "Active")
      .map((member) => member.id);
    const { error } = await supabase
      .from("meetings")
      .insert({
        group_id: group.id,
        id: makeRecordId("meeting"),
        date: String(fields.get("date") ?? todayISO()),
        location: String(fields.get("location") ?? "").trim(),
        present,
        absent: all.filter((id) => !present.includes(id)),
        notes: String(fields.get("notes") ?? "").trim(),
        secretary_remarks: String(fields.get("notes") ?? "").trim(),
        created_by: user.id,
      });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Meeting and attendance register saved.");
    setModal(null);
    await refreshGroup();
  }

  function openCycleForm() {
    if (!roleCan(role, "cycles_manage")) return;
    openModal({
      title: "Start a new VSL cycle",
      description: "The open cycle will close on this new cycle’s start date.",
      onSubmit: (event) => {
        event.preventDefault();
        void saveCycle(event.currentTarget);
      },
      children: (
        <InputField
          name="start_date"
          label="Start date"
          type="date"
          required
          defaultValue={todayISO()}
        />
      ),
    });
  }

  async function saveCycle(form: HTMLFormElement) {
    if (!group) return;
    const startDate = String(new FormData(form).get("start_date") ?? todayISO());
    const currentCycle = data.cycles.find((item) => item.id === group.current_cycle_id);
    if (currentCycle) {
      const { error } = await supabase
        .from("cycles")
        .update({ status: "Closed", end_date: startDate })
        .eq("group_id", group.id)
        .eq("id", currentCycle.id);
      if (error) {
        toast.error(error.message);
        return;
      }
    }
    const { data: created, error } = await supabase
      .from("cycles")
      .insert({ group_id: group.id, start_date: startDate, status: "Open" })
      .select("id")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    const { data: updated, error: groupError } = await supabase
      .from("groups")
      .update({ current_cycle_id: created.id })
      .eq("id", group.id)
      .select("*")
      .single();
    if (groupError) {
      toast.error(groupError.message);
      return;
    }
    setGroup(updated);
    setModal(null);
    toast.success("New savings cycle started.");
    await refreshGroup();
  }

  async function setLoanStatus(loan: Loan, status: string) {
    if (!group || !user) return;
    const { error } = await supabase.rpc("transition_group_loan_status", {
      _group_id: group.id,
      _loan_id: loan.id,
      _new_status: status,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Loan ${loan.id} marked ${status.toLowerCase()}.`);
    setModal(null);
    await refreshGroup();
  }

  function confirmVoid(
    table: "savings" | "shares" | "fines" | "welfare" | "expenses",
    recordId: string,
  ) {
    if (!roleCan(role, "savings_void") || !group) return;
    const update = async () => {
      const { error } = await supabase.rpc("void_group_financial_entry", {
        _group_id: group.id,
        _table_name: table,
        _record_id: recordId,
      });
      if (error) toast.error(error.message);
      else {
        toast.success("The original record was retained and marked void.");
        await refreshGroup();
      }
    };
    openModal({
      title: "Void this transaction?",
      description: "This keeps the original in the activity history and excludes it from totals.",
      children: (
        <p className="text-sm text-muted-foreground">
          Reference <span className="font-medium text-foreground">{recordId}</span>
        </p>
      ),
      onSubmit: (event) => {
        event.preventDefault();
        setModal(null);
        void update();
      },
    });
  }

  async function changeRole(membership: RoleRow, nextRole: KasviaRole) {
    if (!group || !roleCan(role, "users_manage")) return;
    const { error } = await supabase.rpc("set_group_officer_role", {
      _group_id: group.id,
      _user_id: membership.user_id,
      _role: nextRole,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Group role updated.");
      await refreshGroup();
    }
  }

  async function removeOfficer(membership: RoleRow) {
    if (!group || !roleCan(role, "users_manage")) return;
    if (
      !window.confirm(
        "Remove this officer's access to the group? Their sign-in account stays active for any other groups.",
      )
    )
      return;
    const { error } = await supabase.rpc("remove_group_officer", {
      _group_id: group.id,
      _user_id: membership.user_id,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Officer access removed.");
      await refreshGroup();
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const fields = new FormData(event.currentTarget);
    const updates = {
      user_id: user.id,
      display_name: String(fields.get("display_name") ?? "").trim(),
      phone: String(fields.get("phone") ?? "").trim(),
      updated_at: new Date().toISOString(),
    };
    const { data: updated, error } = await supabase
      .from("profiles")
      .upsert(updates)
      .select("*")
      .single();
    if (error) toast.error(error.message);
    else {
      setProfile(updated);
      toast.success("Your profile has been saved.");
    }
  }

  async function saveGroupSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!group) return;
    const fields = new FormData(event.currentTarget);
    const updatedProfile = {
      minWeekly: Number(fields.get("min_weekly")),
      maxWeekly: String(fields.get("max_weekly") ?? "") ? Number(fields.get("max_weekly")) : null,
      meetingFrequency: String(fields.get("meeting_frequency")),
      shareValue: Number(fields.get("share_value")),
    };
    const updatedLoanSettings = {
      interestRate: Number(fields.get("interest_rate")),
      interestMethod: String(fields.get("interest_method")),
      defaultDurationMonths: Number(fields.get("default_duration_months")),
      maxLoanMultiplier: Number(fields.get("max_loan_multiplier")),
    };
    const { data: updated, error } = await supabase
      .from("groups")
      .update({
        name: String(fields.get("group_name") ?? "").trim(),
        location: String(fields.get("group_location") ?? "").trim(),
        savings_settings: updatedProfile,
        loan_settings: updatedLoanSettings,
      })
      .eq("id", group.id)
      .select("*")
      .single();
    if (error) toast.error(error.message);
    else {
      setGroup(updated);
      toast.success("Group rules have been updated.");
      await refreshGroup();
    }
  }

  function downloadReport() {
    if (!reportRows.length) {
      toast.error("There are no matching records to export.");
      return;
    }
    const headers = reportColumns.map((column) => csvCell(column.label)).join(",");
    const rows = reportRows.map((row) =>
      reportColumns.map((column) => csvCell(column.read(row))).join(","),
    );
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([[headers, ...rows].join("\n")], { type: "text/csv;charset=utf-8" }),
    );
    link.href = url;
    link.download = `kasvia_${reportType}_${todayISO()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const reportColumns = useMemo(() => {
    const formats: Record<
      string,
      { label: string; read: (record: Record<string, unknown>) => unknown }[]
    > = {
      members: [
        { label: "Member ID", read: (r) => r["id"] },
        { label: "Name", read: (r) => r["full_name"] },
        { label: "Phone", read: (r) => r["phone"] },
        { label: "Joined", read: (r) => r["date_joined"] },
        { label: "Status", read: (r) => r["membership_status"] },
      ],
      savings: [
        { label: "Reference", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Type", read: (r) => r["type"] },
        { label: "Amount KSh", read: (r) => r["amount"] },
      ],
      shares: [
        { label: "Reference", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Shares", read: (r) => r["number_of_shares"] },
        { label: "Value KSh", read: (r) => r["amount"] },
      ],
      loans: [
        { label: "Loan ID", read: (r) => r["id"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Amount KSh", read: (r) => r["amount"] },
        { label: "Interest KSh", read: (r) => r["interest_amount"] },
        { label: "Balance KSh", read: (r) => r["balance"] },
        { label: "Status", read: (r) => r["status"] },
      ],
      repayments: [
        { label: "Receipt", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Principal KSh", read: (r) => r["principal_portion"] },
        { label: "Interest KSh", read: (r) => r["interest_portion"] },
        { label: "Paid KSh", read: (r) => r["amount_paid"] },
      ],
      fines: [
        { label: "Reference", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Fine type", read: (r) => r["fine_type"] },
        { label: "Amount KSh", read: (r) => r["amount"] },
      ],
      welfare: [
        { label: "Reference", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Member", read: (r) => r["member_name"] },
        { label: "Type", read: (r) => r["type"] },
        { label: "Amount KSh", read: (r) => r["amount"] },
      ],
      expenses: [
        { label: "Reference", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Description", read: (r) => r["description"] },
        { label: "Category", read: (r) => r["category"] },
        { label: "Amount KSh", read: (r) => r["amount"] },
      ],
      meetings: [
        { label: "Meeting", read: (r) => r["id"] },
        { label: "Date", read: (r) => r["date"] },
        { label: "Location", read: (r) => r["location"] },
        { label: "Present", read: (r) => (r["present"] as string[] | undefined)?.length ?? 0 },
        { label: "Absent", read: (r) => (r["absent"] as string[] | undefined)?.length ?? 0 },
      ],
    };
    return formats[reportType] ?? formats["savings"] ?? [];
  }, [reportType]);

  const reportRows = useMemo(() => {
    const source: Record<string, Record<string, unknown>[]> = {
      members: data.members,
      savings: data.savings,
      shares: data.shares,
      loans: data.loans,
      repayments: data.repayments,
      fines: data.fines,
      welfare: data.welfare,
      expenses: data.expenses,
      meetings: data.meetings,
    };
    const dateColumn =
      reportType === "members"
        ? "date_joined"
        : reportType === "loans"
          ? "application_date"
          : "date";
    return (source[reportType] ?? []).filter(
      (record) =>
        record["voided"] !== true &&
        (!reportFrom || String(record[dateColumn] ?? "") >= reportFrom) &&
        (!reportTo || String(record[dateColumn] ?? "") <= reportTo),
    );
  }, [data, reportFrom, reportTo, reportType]);

  const activeMembers = data.members.filter((member) => member.membership_status !== "Deactivated");
  const activeSavings = data.savings.filter((item) => !item.voided);
  const activeFines = data.fines.filter((item) => !item.voided);
  const activeWelfare = data.welfare.filter((item) => !item.voided);
  const activeExpenses = data.expenses.filter((item) => !item.voided);
  const totalSavings = activeSavings.reduce((sum, item) => sum + Number(item.amount), 0);
  const activeRepayments = data.repayments;
  const totalRepayments = activeRepayments.reduce((sum, item) => sum + Number(item.amount_paid), 0);
  const totalFines = activeFines.reduce((sum, item) => sum + Number(item.amount), 0);
  const welfareIn = activeWelfare
    .filter((item) => item.type === "Contribution")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const welfareOut = activeWelfare
    .filter((item) => item.type === "Payment")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const loanOut = data.loans
    .filter((item) => item.disbursed_date && item.status !== "Voided")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const expenseTotal = activeExpenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const cashExpected = calculateExpectedCash({
    savings: totalSavings,
    repayments: totalRepayments,
    fines: totalFines,
    welfareContributions: welfareIn,
    welfarePayments: welfareOut,
    loanDisbursements: loanOut,
    expenses: expenseTotal,
  });
  const outstanding = data.loans
    .filter((item) => ["Active", "Disbursed"].includes(item.status))
    .reduce((sum, item) => sum + Number(item.balance), 0);
  const interestCollected = activeRepayments.reduce(
    (sum, item) => sum + Number(item.interest_portion),
    0,
  );
  const pageMeta = pageInfo[page];
  const PageIcon = pageMeta.icon;
  const filteredMembers = data.members.filter((member) =>
    [member.full_name, member.phone, member.id].some((value) =>
      value.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  const meRole = myGroups.find((item) => item.group_id === group?.id)?.role;
  const visibleNavigation: AppPage[] = [
    ...navGroups.flatMap((section) => section.pages),
    ...(roleCan(role, "users_manage") ? ["people" as const] : []),
    ...(roleCan(role, "audit_view") ? ["audit" as const, "backup" as const] : []),
    "settings",
  ];

  if (authLoading)
    return (
      <div className="kasvia-auth-wait">
        <span className="loading-seal">
          <Activity className="size-5" />
        </span>
        <p>Opening KASVIA…</p>
      </div>
    );

  if (!user || !session || authMode === "reset") {
    const isReset = authMode === "reset";
    const title = isReset
      ? "Choose a new password"
      : authMode === "signup"
        ? "Open your KASVIA account"
        : authMode === "recover"
          ? "Reset your password"
          : "Welcome back";
    return (
      <main className="kasvia-auth-shell">
        <section className="kasvia-auth-image">
          <div className="kasvia-auth-image-inner">
            <div className="auth-brand">
              <img className="brand-emblem" src={kasviaMark.url} alt="KASVIA emblem" />
              <span>KASVIA</span>
            </div>
            <div className="auth-photo-copy">
              <p>COMMUNITY CAPITAL, KEPT TOGETHER</p>
              <h1>
                Small savings.
                <br />
                Stronger futures.
              </h1>
              <span>Tools for the people who keep village savings groups moving.</span>
            </div>
            <div className="auth-image-bottom">
              <span>KAKUMA · KENYA</span>
              <span>01 / 03</span>
            </div>
          </div>
        </section>
        <section className="kasvia-auth-form-wrap">
          <div className="kasvia-auth-form">
            <div className="auth-wordmark">
              <span className="brand-dot" /> KASVIA <span className="brand-divider">/</span> GROUP
              ACCOUNTS
            </div>
            <div className="auth-heading">
              <span className="eyebrow">SAVINGS & INVESTMENT GROUPS</span>
              <h2>{title}</h2>
              <p>
                {authMode === "signup"
                  ? "Create your account, then set up your group and invite its officers."
                  : authMode === "recover"
                    ? "Enter your account email and we’ll send you a secure password-reset link."
                    : isReset
                      ? "Use a new password with at least eight characters."
                      : "Sign in to your group workspace."}
              </p>
            </div>
            {message ? (
              <div className="auth-message" role="status">
                {message}
              </div>
            ) : null}
            <form className="space-y-4" onSubmit={(event) => void submitAuth(event)}>
              {authMode === "signup" ? (
                <>
                  <InputField
                    name="display_name"
                    label="Your full name"
                    required
                    autoComplete="name"
                  />
                  <InputField name="phone" label="Phone number" type="tel" autoComplete="tel" />
                </>
              ) : null}
              {authMode !== "reset" ? (
                <InputField
                  name="email"
                  label="Email address"
                  type="email"
                  required
                  autoComplete="email"
                />
              ) : null}
              {authMode !== "recover" ? (
                <InputField
                  name="password"
                  label={isReset ? "New password" : "Password"}
                  type="password"
                  required
                  autoComplete={
                    isReset
                      ? "new-password"
                      : authMode === "signup"
                        ? "new-password"
                        : "current-password"
                  }
                />
              ) : null}
              <Button className="h-11 w-full" type="submit" disabled={authBusy}>
                {authBusy
                  ? "Please wait…"
                  : isReset
                    ? "Update password"
                    : authMode === "signup"
                      ? "Create account"
                      : authMode === "recover"
                        ? "Send reset link"
                        : "Sign in"}
                {!authBusy && !isReset ? <ArrowUpRight className="size-4" /> : null}
              </Button>
            </form>
            {authMode === "signin" ? (
              <>
                <div className="auth-separator">
                  <span>or continue with</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    className="h-10"
                    onClick={() => void oauthSignIn("google")}
                    disabled={authBusy}
                  >
                    Google
                  </Button>
                  <Button
                    variant="outline"
                    className="h-10"
                    onClick={() => void oauthSignIn("lovable")}
                    disabled={authBusy}
                  >
                    Lovable
                  </Button>
                </div>
                <button
                  className="auth-text-link mt-4"
                  onClick={() => {
                    setAuthMode("recover");
                    setMessage("");
                  }}
                >
                  Forgot your password?
                </button>
              </>
            ) : null}
            <p className="auth-switch">
              {authMode === "signup" ? (
                <>
                  Already have an account?{" "}
                  <button
                    onClick={() => {
                      setAuthMode("signin");
                      setMessage("");
                    }}
                  >
                    Sign in
                  </button>
                </>
              ) : authMode === "recover" || isReset ? (
                <button
                  onClick={() => {
                    setAuthMode("signin");
                    setMessage("");
                  }}
                >
                  Return to sign in
                </button>
              ) : (
                <>
                  New to KASVIA?{" "}
                  <button
                    onClick={() => {
                      setAuthMode("signup");
                      setMessage("");
                    }}
                  >
                    Create account
                  </button>
                </>
              )}
            </p>
            <p className="auth-security">
              <ShieldCheck className="size-4" /> Your group records are private to your group.
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (!group || !user) {
    const signedInUser = user;
    if (!signedInUser) return null;
    return (
      <div className="kasvia-onboarding">
        <header className="onboarding-head">
          <Link to="/" className="onboarding-brand">
            <div className="kasvia-mark small">K</div>KASVIA
          </Link>
          <Button variant="ghost" onClick={() => void signOut()}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </header>
        <main className="onboarding-main">
          <div className="onboarding-step">
            <span>01</span>
            <span>GROUP SETUP</span>
            <span>02</span>
          </div>
          <span className="eyebrow">WELCOME TO KASVIA</span>
          <h1>Start with your group.</h1>
          <p className="onboarding-lede">
            Your group name appears on its records. You’ll become its Administrator and can add
            other officers after setup.
          </p>
          {myGroups.length ? (
            <div className="mt-8 border-y border-border py-6">
              <h2 className="mb-4 font-display text-lg font-semibold">
                Your group access is being prepared
              </h2>
              <p className="text-sm text-muted-foreground">
                No group was found for this account. Enter the code from your invitation for{" "}
                <strong className="text-foreground">{user.email}</strong>, then refresh once the
                Administrator approves.
              </p>
              <div className="mt-4">
                <InviteCodeForm />
              </div>
            </div>
          ) : (
            <form onSubmit={(event) => void createGroup(event)} className="mt-8 space-y-5">
              <InputField
                name="name"
                label="VSL group name"
                required
                placeholder="e.g. Kakuma Umoja VSL Group"
              />
              <InputField
                name="location"
                label="Location"
                placeholder="e.g. Kakuma, Turkana West"
              />
              <Button className="h-11 w-full sm:w-auto" disabled={loading} type="submit">
                Create group <ArrowUpRight className="size-4" />
              </Button>
            </form>
          )}
          {myGroups.length ? null : (
            <div className="mt-8 border-t border-border pt-6">
              <p className="mb-3 text-sm text-muted-foreground">
                Invited to an existing group instead? Use your code here.
              </p>
              <InviteCodeForm />
            </div>
          )}
          <div className="onboarding-note">
            <BadgeCheck className="size-4" />
            <span>
              Your account email is confirmed. Group membership and officer permissions stay under
              your group’s control.
            </span>
          </div>
        </main>
      </div>
    );
  }

  const activeGroup = group as ActiveGroup;
  const signedInUser = user;

  return (
    <div className="kasvia-app">
      <aside className="kasvia-sidebar">
        <Link to="/" className="sidebar-brand">
          <img className="brand-emblem" src={kasviaMark.url} alt="" />
          <div>
            <span>KASVIA</span>
            <small>GROUP ACCOUNTS</small>
          </div>
        </Link>
        <div className="sidebar-group">
          <span className="sidebar-label">ACTIVE GROUP</span>
          <div className="group-switch-wrap">
            <select
              className="group-switch"
              value={activeGroup.id}
              onChange={(event) => void switchGroup(event.target.value)}
              aria-label="Choose active group"
            >
              {myGroups
                .filter((item) => item.group)
                .map((item) => (
                  <option key={item.group_id} value={item.group_id}>
                    {item.group?.name}
                  </option>
                ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
          <span className="group-location">
            {activeGroup.location || "Kenya"} <span>·</span> KES
          </span>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          {navGroups.map((section) => (
            <div className="nav-section" key={section.label}>
              <span className="sidebar-label">{section.label}</span>
              {section.pages.map((item) => {
                const Icon = pageInfo[item].icon;
                return (
                  <button
                    key={item}
                    className={`side-nav-item ${page === item ? "is-active" : ""}`}
                    onClick={() => {
                      setPage(item);
                      setMobileNavOpen(false);
                    }}
                  >
                    <Icon className="size-4" />
                    <span>{item === "overview" ? "Overview" : pageInfo[item].title}</span>
                    {item === "loans" && data.loans.some((loan) => loan.status === "Pending") ? (
                      <span className="nav-count">
                        {data.loans.filter((loan) => loan.status === "Pending").length}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
          {roleCan(role, "users_manage") || roleCan(role, "audit_view") ? (
            <div className="nav-section">
              <span className="sidebar-label">ADMINISTRATION</span>
              {roleCan(role, "users_manage") ? (
                <button
                  className={`side-nav-item ${page === "people" ? "is-active" : ""}`}
                  onClick={() => setPage("people")}
                >
                  <ShieldCheck className="size-4" />
                  <span>People & roles</span>
                </button>
              ) : null}
              {roleCan(role, "audit_view") ? (
                <>
                  <button
                    className={`side-nav-item ${page === "audit" ? "is-active" : ""}`}
                    onClick={() => setPage("audit")}
                  >
                    <ClipboardList className="size-4" />
                    <span>Activity history</span>
                  </button>
                  <button
                    className={`side-nav-item ${page === "backup" ? "is-active" : ""}`}
                    onClick={() => setPage("backup")}
                  >
                    <CloudDownload className="size-4" />
                    <span>Backup & export</span>
                  </button>
                </>
              ) : null}
              {roleCan(role, "settings_manage") ? (
                <button
                  className={`side-nav-item ${page === "settings" ? "is-active" : ""}`}
                  onClick={() => setPage("settings")}
                >
                  <Settings2 className="size-4" />
                  <span>Group settings</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="nav-section">
              <span className="sidebar-label">ACCOUNT</span>
              <button
                className={`side-nav-item ${page === "settings" ? "is-active" : ""}`}
                onClick={() => setPage("settings")}
              >
                <Settings2 className="size-4" />
                <span>My profile</span>
              </button>
            </div>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-role">
            <span className="role-icon">
              <ShieldCheck className="size-4" />
            </span>
            <span>
              <b>{role ? roleName(role) : "Group member"}</b>
              <small>{profile?.display_name || signedInUser.email}</small>
            </span>
          </div>
          <Separator className="my-3" />
          <button className="sidebar-signout" onClick={() => void signOut()}>
            <LogOut className="size-4" /> Sign out
          </button>
          <span className="sidebar-version">KASVIA · KAKUMA, KENYA</span>
        </div>
      </aside>

      <main className="kasvia-main">
        <header className="app-topbar">
          <div className="mobile-brand">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
            >
              <Menu className="size-5" />
            </Button>
            <img className="brand-emblem small" src={kasviaMark.url} alt="" />
            <strong>KASVIA</strong>
          </div>
          <div className="topbar-place">
            <span className="live-dot" /> GROUP WORKSPACE <span>/</span> {activeGroup.name}
          </div>
          <div className="topbar-actions">
            <div className="topbar-date">
              <CalendarDays className="size-4" />
              {new Date().toLocaleDateString("en-KE", {
                weekday: "short",
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </div>
            <div
              className="topbar-avatar"
              title={profile?.display_name || signedInUser.email || "Account"}
            >
              {(profile?.display_name || signedInUser.email || "K").slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>
        {mobileNavOpen ? (
          <div className="mobile-nav-panel">
            {visibleNavigation.map((item) => (
              <button
                key={item}
                onClick={() => {
                  setPage(item);
                  setMobileNavOpen(false);
                }}
              >
                <span>{pageInfo[item].title}</span>
                {page === item ? <Check className="size-4" /> : null}
              </button>
            ))}
          </div>
        ) : null}
        <div className="app-content">
          <div className="page-heading">
            <div className="page-heading-title">
              <span className="page-icon">
                <PageIcon className="size-5" />
              </span>
              <div>
                <div className="eyebrow">{pageMeta.eyebrow}</div>
                <h1>{pageMeta.title}</h1>
              </div>
            </div>
            <div className="heading-context">
              <span className="context-member">
                <CircleUserRound className="size-4" /> {role ? roleName(role) : "Member"}
              </span>
              <span className="context-divider" />
              <span>{activeGroup.location || "Kenya"}</span>
            </div>
          </div>
          {loading ? (
            <div className="page-loading">
              <span className="loading-seal">
                <Activity className="size-5" />
              </span>
              <span>Loading group records…</span>
            </div>
          ) : (
            <div className="page-view">{renderPage()}</div>
          )}
        </div>
      </main>

      <Dialog
        open={Boolean(modal)}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent className="kasvia-dialog sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{modal?.title}</DialogTitle>
            {modal?.description ? <DialogDescription>{modal.description}</DialogDescription> : null}
          </DialogHeader>
          {modal?.onSubmit ? (
            <form className="space-y-5" onSubmit={modal.onSubmit}>
              {modal.children}
              <DialogFooter className="gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button type="submit">
                  <Check className="size-4" /> Save record
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <>
              {modal?.children}
              <DialogFooter>
                <Button variant="outline" onClick={() => setModal(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );

  function renderPage() {
    if (page === "overview") return <Overview />;
    if (page === "members") return <MembersPage />;
    if (page === "savings") return <SavingsPage />;
    if (page === "loans") return <LoansPage />;
    if (page === "repayments") return <RepaymentsPage />;
    if (page === "funds") return <FundsPage />;
    if (page === "cash") return <CashPage />;
    if (page === "meetings") return <MeetingsPage />;
    if (page === "reports") return <ReportsPage />;
    if (page === "cycles") return <CyclesPage />;
    if (page === "people") return <PeoplePage />;
    if (page === "rules")
      return <GroupRules groupId={activeGroup.id} canManage={role === "admin"} />;
    if (page === "audit") return <AuditPage />;
    if (page === "backup") return <BackupPage />;
    return <SettingsPage />;
  }

  function Overview() {
    const today = todayISO();
    const todaySavings = activeSavings
      .filter((item) => item.date === today)
      .reduce((sum, item) => sum + Number(item.amount), 0);
    const todayRepayments = data.repayments
      .filter((item) => item.date === today)
      .reduce((sum, item) => sum + Number(item.amount_paid), 0);
    const todayDisbursements = data.loans
      .filter((item) => item.disbursed_date === today)
      .reduce((sum, item) => sum + Number(item.amount), 0);
    const todayExpenses = activeExpenses
      .filter((item) => item.date === today)
      .reduce((sum, item) => sum + Number(item.amount), 0);
    const latest = [
      ...data.savings.map((row) => ({
        id: row.id,
        date: row.date,
        person: row.member_name,
        label: "Savings",
        amount: row.amount,
        icon: ArrowDownLeft,
      })),
      ...data.repayments.map((row) => ({
        id: row.id,
        date: row.date,
        person: row.member_name,
        label: "Loan repayment",
        amount: row.amount_paid,
        icon: ArrowDownLeft,
      })),
      ...data.expenses.map((row) => ({
        id: row.id,
        date: row.date,
        person: row.description,
        label: "Expense",
        amount: -row.amount,
        icon: ArrowUpRight,
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);
    return (
      <div className="space-y-8">
        <div className="today-band">
          <div className="today-band-copy">
            <span className="eyebrow">
              {new Date().toLocaleDateString("en-KE", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </span>
            <h2>{activeGroup.name}</h2>
            <p>
              {activeGroup.location || "Kenya"} <span>·</span> Your group’s financial position and
              recent activity.
            </p>
          </div>
          <div className="today-kas">
            <span>AVAILABLE CASH*</span>
            <strong>{formatKES(cashExpected)}</strong>
            <small>
              *Based on recorded activity ·{" "}
              <button className="cash-link" onClick={() => setPage("cash")}>
                Reconcile
              </button>
            </small>
          </div>
        </div>
        {!data.members.length ? (
          <div className="empty-start">
            <div className="empty-start-mark">
              <Users className="size-5" />
            </div>
            <div>
              <span className="eyebrow">FIRST THINGS FIRST</span>
              <h3>Build your member register.</h3>
              <p>
                Start with the people in your group. Then record savings, meetings, loans and shared
                funds here.
              </p>
            </div>
            <Button
              onClick={() => {
                setPage("members");
                openMemberForm();
              }}
              disabled={!roleCan(role, "members_create")}
            >
              <Plus className="size-4" /> Register first member
            </Button>
          </div>
        ) : null}
        <div>
          <SectionHeading
            title="Today’s activity"
            detail="New contributions and outflows recorded today."
          />
          <div className="metric-grid four">
            <Metric
              label="Savings collected"
              value={formatKES(todaySavings)}
              icon={ArrowDownLeft}
              tone="green"
            />
            <Metric
              label="Loan repayments"
              value={formatKES(todayRepayments)}
              icon={ArrowDownLeft}
              tone="blue"
            />
            <Metric
              label="Loans disbursed"
              value={formatKES(todayDisbursements)}
              icon={ArrowUpRight}
              tone="gold"
            />
            <Metric
              label="Expenses"
              value={formatKES(todayExpenses)}
              icon={ArrowUpRight}
              tone="coral"
            />
          </div>
        </div>
        <div>
          <SectionHeading
            title="Group position"
            detail="Cumulative totals across all recorded group activity."
          />
          <div className="metric-grid four">
            <Metric label="Active members" value={String(activeMembers.length)} icon={Users} />
            <Metric
              label="Total savings"
              value={formatKES(totalSavings)}
              icon={Wallet}
              tone="green"
            />
            <Metric
              label="Outstanding loans"
              value={formatKES(outstanding)}
              icon={HandCoins}
              tone="coral"
            />
            <Metric
              label="Interest collected"
              value={formatKES(interestCollected)}
              icon={Banknote}
              tone="gold"
            />
          </div>
        </div>
        <div className="overview-lower">
          <div className="activity-section">
            <SectionHeading
              title="Recent entries"
              detail="Latest savings, repayments and expenses."
              action={
                <Button variant="ghost" size="sm" onClick={() => setPage("reports")}>
                  View records <ArrowUpRight className="size-3.5" />
                </Button>
              }
            />
            {latest.length ? (
              <div className="activity-list">
                {latest.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div className="activity-row" key={`${item.label}-${item.id}`}>
                      <span
                        className={`activity-icon ${item.amount < 0 ? "activity-out" : "activity-in"}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="activity-description">
                        <b>{item.person || item.label}</b>
                        <small>
                          {item.label} · {item.id}
                        </small>
                      </span>
                      <span className="activity-date">{item.date}</span>
                      <Amount value={item.amount} muted={item.amount < 0} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="empty-copy">No financial entries yet.</p>
            )}
          </div>
          <div className="overview-side">
            <div className="side-section">
              <SectionHeading title="Loans at a glance" />
              <div className="loan-status-list">
                <div>
                  <span>Pending approval</span>
                  <b>{data.loans.filter((item) => item.status === "Pending").length}</b>
                </div>
                <div>
                  <span>Active balances</span>
                  <b>
                    {
                      data.loans.filter((item) => ["Active", "Disbursed"].includes(item.status))
                        .length
                    }
                  </b>
                </div>
                <div>
                  <span>Fully repaid</span>
                  <b>{data.loans.filter((item) => item.status === "Fully Paid").length}</b>
                </div>
              </div>
            </div>
            <div className="cycle-callout">
              <div>
                <span className="eyebrow">CURRENT CYCLE</span>
                <p>
                  {data.cycles.find((item) => item.id === activeGroup.current_cycle_id)
                    ?.start_date ?? "No open cycle"}
                </p>
              </div>
              <Activity className="size-5" />
            </div>
          </div>
        </div>
        <footer className="page-footnote">
          <ShieldCheck className="size-4" /> Group records are visible only to signed-in members of
          this activeGroup.
        </footer>
      </div>
    );
  }

  function Metric({
    label,
    value,
    icon: Icon,
    tone = "plain",
  }: {
    label: string;
    value: string;
    icon: typeof Activity;
    tone?: string;
  }) {
    return (
      <div className="metric-item">
        <div className={`metric-icon metric-${tone}`}>
          <Icon className="size-[18px]" />
        </div>
        <div className="metric-copy">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      </div>
    );
  }

  function MembersPage() {
    const canAdd = roleCan(role, "members_create");
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Membership"
          detail={`${filteredMembers.length} ${filteredMembers.length === 1 ? "person" : "people"} in the register.`}
          action={
            canAdd ? (
              <Button onClick={() => openMemberForm()}>
                <Plus className="size-4" /> Register member
              </Button>
            ) : null
          }
        />
        <div className="table-tools">
          <div className="search-wrap">
            <Search className="size-4" />
            <Input
              aria-label="Search members"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, ID or phone…"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => setPage("reports")}>
            <Download className="size-4" /> Export list
          </Button>
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Gender</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            {filteredMembers.length ? (
              <TableBody>
                {filteredMembers.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="row-primary">{member.full_name}</div>
                      <div className="row-subtle">{member.id}</div>
                    </TableCell>
                    <TableCell>{member.gender || "—"}</TableCell>
                    <TableCell>{member.phone || "—"}</TableCell>
                    <TableCell>{member.date_joined}</TableCell>
                    <TableCell>
                      <StatusPill value={member.membership_status} />
                    </TableCell>
                    <TableCell>
                      <div className="row-actions">
                        {roleCan(role, "members_edit") ? (
                          <Button variant="ghost" size="sm" onClick={() => openMemberForm(member)}>
                            Edit
                          </Button>
                        ) : null}
                        {roleCan(role, "members_deactivate") &&
                        member.membership_status !== "Deactivated" ? (
                          <Button variant="ghost" size="sm" onClick={() => void deactivate(member)}>
                            Deactivate
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={6}>
                {query ? "No members match that search." : "No members in the register yet."}
              </EmptyRows>
            )}
          </Table>
        </div>
        <p className="table-note">
          <ShieldCheck className="size-4" /> Member details are available to signed-in group
          officers.
        </p>
      </div>
    );
  }

  async function deactivate(member: Member) {
    if (!group) return;
    openModal({
      title: "Deactivate this member?",
      description:
        "The member’s historical savings, loan and attendance records will remain in the group register.",
      children: (
        <p>
          {member.full_name} · {member.id}
        </p>
      ),
      onSubmit: (event) => {
        event.preventDefault();
        void supabase
          .from("members")
          .update({ membership_status: "Deactivated" })
          .eq("group_id", activeGroup.id)
          .eq("id", member.id)
          .then(({ error }) => {
            if (error) toast.error(error.message);
            else {
              toast.success("Member deactivated; existing records retained.");
              void refreshGroup();
            }
          });
        setModal(null);
      },
    });
  }

  function SavingsPage() {
    const [tab, setTab] = useState<"savings" | "shares">("savings");
    const shownSavings = data.savings.filter(
      (record) =>
        record.member_name.toLowerCase().includes(query.toLowerCase()) ||
        record.id.toLowerCase().includes(query.toLowerCase()),
    );
    const shownShares = data.shares.filter(
      (record) =>
        record.member_name.toLowerCase().includes(query.toLowerCase()) ||
        record.id.toLowerCase().includes(query.toLowerCase()),
    );
    const shareCount = data.shares
      .filter((record) => !record.voided)
      .reduce((sum, record) => sum + record.number_of_shares, 0);
    return (
      <div className="space-y-5">
        <div className="section-heading-inline">
          <SectionHeading
            title="Contribution ledger"
            detail="Regular savings and member shares are kept as separate records."
            action={
              roleCan(role, "savings_record") ? (
                <Button onClick={() => openSavingsForm(tab)}>
                  <Plus className="size-4" /> {tab === "savings" ? "Record savings" : "Buy shares"}
                </Button>
              ) : null
            }
          />
          <div className="segment-control">
            <button
              className={tab === "savings" ? "selected" : ""}
              onClick={() => setTab("savings")}
            >
              Savings
            </button>
            <button className={tab === "shares" ? "selected" : ""} onClick={() => setTab("shares")}>
              Share ledger
            </button>
          </div>
        </div>
        <div className="metric-grid three">
          <Metric
            label="Savings recorded"
            value={formatKES(totalSavings)}
            icon={Wallet}
            tone="green"
          />
          <Metric label="Savings entries" value={String(activeSavings.length)} icon={Receipt} />
          <Metric
            label="Shares purchased"
            value={String(shareCount)}
            icon={BadgeCheck}
            tone="gold"
          />
        </div>
        <div className="table-tools">
          <div className="search-wrap">
            <Search className="size-4" />
            <Input
              aria-label="Search savings records"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search member or reference…"
            />
          </div>
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>{tab === "savings" ? "Type" : "Shares"}</TableHead>
                <TableHead className="text-right">
                  {tab === "savings" ? "Amount" : "Share value"}
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            {tab === "savings" ? (
              shownSavings.length ? (
                <TableBody>
                  {shownSavings.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="font-mono text-xs">{record.id}</TableCell>
                      <TableCell>{record.date}</TableCell>
                      <TableCell>{record.member_name}</TableCell>
                      <TableCell>{record.type}</TableCell>
                      <TableCell className="text-right">
                        <Amount value={record.amount} />
                      </TableCell>
                      <TableCell>
                        <StatusPill value={record.voided ? "Voided" : "Active"} />
                      </TableCell>
                      <TableCell className="text-right">
                        {roleCan(role, "savings_void") && !record.voided ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => confirmVoid("savings", record.id)}
                          >
                            Void
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              ) : (
                <EmptyRows columns={7}>No savings match this search.</EmptyRows>
              )
            ) : shownShares.length ? (
              <TableBody>
                {shownShares.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-mono text-xs">{record.id}</TableCell>
                    <TableCell>{record.date}</TableCell>
                    <TableCell>{record.member_name}</TableCell>
                    <TableCell>{record.number_of_shares}</TableCell>
                    <TableCell className="text-right">
                      <Amount value={record.amount} />
                    </TableCell>
                    <TableCell>
                      <StatusPill value={record.voided ? "Voided" : "Active"} />
                    </TableCell>
                    <TableCell className="text-right">
                      {roleCan(role, "savings_void") && !record.voided ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => confirmVoid("shares", record.id)}
                        >
                          Void
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={7}>No share purchases match this search.</EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function LoansPage() {
    const filter = loanFilter;
    const setFilter = setLoanFilter;
    const filters = ["All", "Pending", "Approved", "Active", "Fully Paid", "Rejected", "Defaulted"];
    const loans = data.loans.filter(
      (loan) =>
        (filter === "All" || loan.status === filter) &&
        [loan.id, loan.member_name, loan.status].some((value) =>
          value.toLowerCase().includes(query.toLowerCase()),
        ),
    );
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Loan register"
          detail={`${data.loans.filter((loan) => loan.status === "Pending").length} applications awaiting approval.`}
          action={
            roleCan(role, "loans_apply") ? (
              <Button onClick={() => openLoanForm()}>
                <Plus className="size-4" /> New application
              </Button>
            ) : null
          }
        />
        <div className="metric-grid three">
          <Metric
            label="Outstanding balance"
            value={formatKES(outstanding)}
            icon={HandCoins}
            tone="coral"
          />
          <Metric
            label="Active loans"
            value={String(
              data.loans.filter((loan) => ["Active", "Disbursed"].includes(loan.status)).length,
            )}
            icon={Activity}
          />
          <Metric
            label="Interest earned"
            value={formatKES(interestCollected)}
            icon={Banknote}
            tone="gold"
          />
        </div>
        <div className="table-tools">
          <div className="segment-control scrollable">
            {filters.map((item) => (
              <button
                key={item}
                className={filter === item ? "selected" : ""}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="search-wrap">
            <Search className="size-4" />
            <Input
              aria-label="Search loans"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search ID or member…"
            />
          </div>
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Loan / member</TableHead>
                <TableHead>Applied</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Interest</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            {loans.length ? (
              <TableBody>
                {loans.map((loan) => (
                  <TableRow key={loan.id}>
                    <TableCell>
                      <div className="row-primary">{loan.id}</div>
                      <div className="row-subtle">{loan.member_name}</div>
                    </TableCell>
                    <TableCell>{loan.application_date}</TableCell>
                    <TableCell>
                      <Amount value={loan.amount} />
                    </TableCell>
                    <TableCell>
                      <Amount value={loan.interest_amount} muted />
                    </TableCell>
                    <TableCell>
                      <Amount value={loan.balance} />
                    </TableCell>
                    <TableCell>
                      <StatusPill value={loan.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => openLoanDetail(loan)}>
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={7}>No loans match this filter.</EmptyRows>
            )}
          </Table>
        </div>
        <div className="inline-note">
          <CircleAlert className="size-4" /> Applications use the group’s configured interest
          method. Administrators approve; Administrators and Treasurers can disburse and record
          payments.
        </div>
      </div>
    );
  }

  function openLoanDetail(loan: Loan) {
    const repayments = data.repayments.filter((item) => item.loan_id === loan.id);
    const details = (
      <div className="space-y-5">
        <div className="loan-detail-amount">
          <span>Remaining balance</span>
          <b>{formatKES(loan.balance)}</b>
          <div>
            <StatusPill value={loan.status} />
            <span>
              {loan.interest_rate}% · {loan.interest_method}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Detail label="Borrower" value={loan.member_name} />
          <Detail label="Requested" value={formatKES(loan.amount)} />
          <Detail label="Interest" value={formatKES(loan.interest_amount)} />
          <Detail label="Total repayable" value={formatKES(loan.total_repayable)} />
          <Detail label="Purpose" value={loan.purpose || "—"} />
          <Detail label="Term" value={`${loan.repayment_period} months`} />
          <Detail label="Guarantors" value={loan.guarantors || "—"} />
          <Detail label="Applied" value={loan.application_date} />
        </div>
        <Separator />
        <div>
          <h3 className="mb-3 text-sm font-semibold">Payments recorded · {repayments.length}</h3>
          {repayments.length ? (
            repayments.map((item) => (
              <div
                key={item.id}
                className="flex justify-between border-b border-border py-2 text-sm"
              >
                <span>
                  {item.date} · {item.id}
                </span>
                <Amount value={item.amount_paid} />
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No repayments yet.</p>
          )}
        </div>
      </div>
    );
    openModal({
      title: `${loan.id} · ${loan.member_name}`,
      description: "Loan status, interest and payment history.",
      children: details,
    });
    if (loan.status === "Pending" && roleCan(role, "loans_approve"))
      setModal({
        title: `${loan.id} · ${loan.member_name}`,
        description: "Loan status, interest and payment history.",
        children: (
          <>
            {details}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => void setLoanStatus(loan, "Rejected")}>
                Reject
              </Button>
              <Button onClick={() => void setLoanStatus(loan, "Approved")}>
                <Check className="size-4" /> Approve
              </Button>
            </div>
          </>
        ),
      });
    else if (loan.status === "Approved" && roleCan(role, "loans_disburse"))
      setModal({
        title: `${loan.id} · ${loan.member_name}`,
        description: "Loan status, interest and payment history.",
        children: (
          <>
            {details}
            <div className="flex justify-end">
              <Button onClick={() => void setLoanStatus(loan, "Active")}>
                <ArrowUpRight className="size-4" /> Confirm disbursement
              </Button>
            </div>
          </>
        ),
      });
    else if (["Active", "Disbursed"].includes(loan.status) && roleCan(role, "repayments_record"))
      setModal({
        title: `${loan.id} · ${loan.member_name}`,
        description: "Loan status, interest and payment history.",
        children: (
          <>
            {details}
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setModal(null);
                  openRepaymentForm(loan.id);
                }}
              >
                <Plus className="size-4" /> Record repayment
              </Button>
            </div>
          </>
        ),
      });
  }

  function RepaymentsPage() {
    const rows = data.repayments.filter(
      (record) =>
        record.member_name.toLowerCase().includes(query.toLowerCase()) ||
        record.id.toLowerCase().includes(query.toLowerCase()) ||
        record.loan_id.toLowerCase().includes(query.toLowerCase()),
    );
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Repayment register"
          detail="Each payment is split between principal and interest."
          action={
            roleCan(role, "repayments_record") ? (
              <Button onClick={() => openRepaymentForm()}>
                <Plus className="size-4" /> Record repayment
              </Button>
            ) : null
          }
        />
        <div className="metric-grid three">
          <Metric
            label="Total received"
            value={formatKES(totalRepayments)}
            icon={ArrowDownLeft}
            tone="green"
          />
          <Metric
            label="Principal repaid"
            value={formatKES(data.repayments.reduce((sum, row) => sum + row.principal_portion, 0))}
            icon={Banknote}
          />
          <Metric
            label="Interest collected"
            value={formatKES(interestCollected)}
            icon={ArrowUpRight}
            tone="gold"
          />
        </div>
        <div className="table-tools">
          <div className="search-wrap">
            <Search className="size-4" />
            <Input
              aria-label="Search repayments"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search receipt, member or loan…"
            />
          </div>
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Member / loan</TableHead>
                <TableHead>Principal</TableHead>
                <TableHead>Interest</TableHead>
                <TableHead>Total paid</TableHead>
                <TableHead>Method</TableHead>
              </TableRow>
            </TableHeader>
            {rows.length ? (
              <TableBody>
                {rows.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-mono text-xs">{record.id}</TableCell>
                    <TableCell>{record.date}</TableCell>
                    <TableCell>
                      <div className="row-primary">{record.member_name}</div>
                      <div className="row-subtle">{record.loan_id}</div>
                    </TableCell>
                    <TableCell>
                      <Amount value={record.principal_portion} muted />
                    </TableCell>
                    <TableCell>
                      <Amount value={record.interest_portion} muted />
                    </TableCell>
                    <TableCell>
                      <Amount value={record.amount_paid} />
                    </TableCell>
                    <TableCell>{record.method}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={7}>No repayments recorded yet.</EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function FundsPage() {
    const tab = fundsTab;
    const setTab = setFundsTab;
    const records = tab === "fines" ? data.fines : tab === "welfare" ? data.welfare : data.expenses;
    const filtered = records.filter(
      (record) =>
        ("member_name" in record ? record.member_name : record.description)
          .toLowerCase()
          .includes(query.toLowerCase()) || record.id.toLowerCase().includes(query.toLowerCase()),
    );
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Fund entries"
          detail="Contributions, welfare support and group expenses."
          action={
            roleCan(
              role,
              `${tab === "fines" ? "fines" : tab === "welfare" ? "welfare" : "expenses"}_record`,
            ) ? (
              <Button onClick={() => openFundForm(tab)}>
                <Plus className="size-4" /> New entry
              </Button>
            ) : null
          }
        />
        <div className="segment-control">
          <button className={tab === "fines" ? "selected" : ""} onClick={() => setTab("fines")}>
            Fines
          </button>
          <button className={tab === "welfare" ? "selected" : ""} onClick={() => setTab("welfare")}>
            Welfare
          </button>
          <button
            className={tab === "expenses" ? "selected" : ""}
            onClick={() => setTab("expenses")}
          >
            Expenses
          </button>
        </div>
        <div className="metric-grid three">
          <Metric
            label="Fines collected"
            value={formatKES(totalFines)}
            icon={Banknote}
            tone="gold"
          />
          <Metric
            label="Welfare balance"
            value={formatKES(welfareIn - welfareOut)}
            icon={HeartHandshake}
            tone="green"
          />
          <Metric
            label="Group expenses"
            value={formatKES(expenseTotal)}
            icon={ArrowUpRight}
            tone="coral"
          />
        </div>
        <div className="table-tools">
          <div className="search-wrap">
            <Search className="size-4" />
            <Input
              aria-label="Search fund entries"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search member, description or ID…"
            />
          </div>
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>{tab === "expenses" ? "Description" : "Member"}</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            {filtered.length ? (
              <TableBody>
                {filtered.map((record) => {
                  const line = record as Fine | Welfare | Expense;
                  const label =
                    "fine_type" in line
                      ? line.fine_type
                      : "type" in line
                        ? line.type
                        : line.category;
                  const person = "description" in line ? line.description : line.member_name;
                  return (
                    <TableRow key={line.id}>
                      <TableCell className="font-mono text-xs">{line.id}</TableCell>
                      <TableCell>{line.date}</TableCell>
                      <TableCell>{person}</TableCell>
                      <TableCell>{label}</TableCell>
                      <TableCell>
                        <Amount value={line.amount} />
                      </TableCell>
                      <TableCell>
                        <StatusPill value={line.voided ? "Voided" : "Active"} />
                      </TableCell>
                      <TableCell className="text-right">
                        {roleCan(role, "savings_void") && !line.voided ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => confirmVoid(tab, line.id)}
                          >
                            Void
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            ) : (
              <EmptyRows columns={7}>No entries in this section yet.</EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function CashPage() {
    const canReconcile = canManageFinance(role);
    const rows = [
      ["Savings collected", totalSavings, "in"],
      ["Loan repayments", totalRepayments, "in"],
      ["Fines collected", totalFines, "in"],
      ["Welfare contributions", welfareIn, "in"],
      ["Loans disbursed", loanOut, "out"],
      ["Expenses", expenseTotal, "out"],
      ["Welfare payments", welfareOut, "out"],
    ] as const;
    const actual = Number(cashCount);
    const difference = Math.round((actual - cashExpected) * 100) / 100;
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Cash reconciliation"
          detail="Compare group cash on hand with its expected balance from recorded transactions."
        />
        <div className="cash-total-band">
          <div>
            <span className="eyebrow">EXPECTED CASH BALANCE</span>
            <strong>{formatKES(cashExpected)}</strong>
            <p>
              Calculated from savings, repayments, fines, welfare, loan disbursements and expenses.
            </p>
          </div>
          <Wallet className="size-7" />
        </div>
        <div className="cash-breakdown">
          <div className="cash-breakdown-head">
            <b>Cash flow summary</b>
            <span>All recorded entries</span>
          </div>
          {rows.map(([label, amount, direction]) => (
            <div className="cash-line" key={label}>
              <span className={direction === "in" ? "cash-flow-in" : "cash-flow-out"}>
                {direction === "in" ? (
                  <ArrowDownLeft className="size-4" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
              </span>
              <span>{label}</span>
              <Amount value={direction === "in" ? amount : -amount} muted={direction === "out"} />
            </div>
          ))}
          <div className="cash-line cash-line-total">
            <b>Expected balance</b>
            <Amount value={cashExpected} />
          </div>
        </div>
        {canReconcile ? (
          <div className="reconcile-form">
            <div>
              <h3>Compare physical cash</h3>
              <p>Enter the cash counted by your group’s officers.</p>
            </div>
            <div className="reconcile-controls">
              <div className="space-y-2">
                <Label htmlFor="physical_cash">Cash counted (KSh)</Label>
                <Input
                  id="physical_cash"
                  type="number"
                  min={0}
                  step="0.01"
                  value={cashCount}
                  onChange={(event) => {
                    setCashCount(event.target.value);
                    setCashReconciled(false);
                  }}
                  placeholder="0.00"
                />
              </div>
              <Button onClick={() => setCashReconciled(true)} disabled={!cashCount}>
                Compare
              </Button>
            </div>
            {cashReconciled ? (
              <div
                className={`reconcile-result ${Math.abs(difference) < 0.01 ? "reconcile-match" : "reconcile-difference"}`}
                role="status"
              >
                {Math.abs(difference) < 0.01 ? (
                  <Check className="size-4" />
                ) : (
                  <CircleAlert className="size-4" />
                )}
                {Math.abs(difference) < 0.01
                  ? "Cash counted matches the expected balance."
                  : `${difference > 0 ? "Surplus" : "Shortfall"} of ${formatKES(Math.abs(difference))}. Review the cash records before closing the cycle.`}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="inline-note">
            <ShieldCheck className="size-4" /> Cash totals are available to the Treasurer and
            Administrator roles.
          </div>
        )}
      </div>
    );
  }

  function MeetingsPage() {
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Meeting register"
          detail={`${data.meetings.length} meeting records.`}
          action={
            roleCan(role, "meetings_record") ? (
              <Button onClick={() => openMeetingForm()}>
                <Plus className="size-4" /> New meeting
              </Button>
            ) : null
          }
        />
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Meeting</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Present</TableHead>
                <TableHead>Absent</TableHead>
                <TableHead>Remarks</TableHead>
              </TableRow>
            </TableHeader>
            {data.meetings.length ? (
              <TableBody>
                {data.meetings.map((meeting) => (
                  <TableRow key={meeting.id}>
                    <TableCell className="font-mono text-xs">{meeting.id}</TableCell>
                    <TableCell>{meeting.date}</TableCell>
                    <TableCell>{meeting.location || "—"}</TableCell>
                    <TableCell>{meeting.present.length}</TableCell>
                    <TableCell>{meeting.absent.length}</TableCell>
                    <TableCell className="max-w-52 truncate">{meeting.notes || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={6}>No meetings recorded yet.</EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function ReportsPage() {
    const reportTypes: [string, string][] = [
      ["savings", "Savings report"],
      ["shares", "Share ledger"],
      ["loans", "Loan report"],
      ["repayments", "Repayment report"],
      ["fines", "Fine report"],
      ["welfare", "Welfare report"],
      ["expenses", "Expense report"],
      ["members", "Member register"],
      ["meetings", "Meeting summary"],
    ];

    return (
      <div className="space-y-6">
        <SectionHeading
          title="Group reports"
          detail="Choose a register and date range, then print or export the results."
        />
        <div className="report-controls">
          <div className="space-y-2">
            <Label htmlFor="report-type">Report type</Label>
            <Select
              value={reportType}
              onValueChange={(value) => {
                setReportType(value);
                setReportReady(false);
              }}
            >
              <SelectTrigger id="report-type" className="kasvia-select-trigger">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {reportTypes.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="report_from">From</Label>
            <Input id="report_from" type="date" defaultValue={reportFrom} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="report_to">To</Label>
            <Input id="report_to" type="date" defaultValue={reportTo} />
          </div>
          <Button
            onClick={() => {
              const from =
                (document.getElementById("report_from") as HTMLInputElement | null)?.value ?? "";
              const to =
                (document.getElementById("report_to") as HTMLInputElement | null)?.value ?? "";
              setReportFrom(from);
              setReportTo(to);
              setReportReady(true);
            }}
          >
            Generate report
          </Button>
        </div>
        <div className="report-result-heading">
          <div>
            <span className="eyebrow">
              {reportReady ? `${reportRows.length} RECORDS` : "READY WHEN YOU ARE"}
            </span>
            <h2>
              {reportReady
                ? `${reportType[0]?.toUpperCase()}${reportType.slice(1)} register`
                : "Select a report period"}
            </h2>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={downloadReport}
              disabled={!reportReady || !reportRows.length}
            >
              <Download className="size-4" /> CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()} disabled={!reportReady}>
              <Printer className="size-4" /> Print
            </Button>
          </div>
        </div>
        {reportReady ? (
          <div className="data-table-wrap">
            <Table>
              <TableHeader>
                <TableRow>
                  {reportColumns.map((column) => (
                    <TableHead key={column.label}>{column.label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              {reportRows.length ? (
                <TableBody>
                  {reportRows.map((row, index) => (
                    <TableRow key={`${String(row["id"] ?? index)}-${index}`}>
                      {reportColumns.map((column) => (
                        <TableCell key={column.label}>{String(column.read(row) ?? "—")}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              ) : (
                <EmptyRows columns={reportColumns.length}>
                  No records match this date range.
                </EmptyRows>
              )}
            </Table>
          </div>
        ) : null}
      </div>
    );
  }

  function CyclesPage() {
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Savings cycles"
          detail="Each cycle retains its own dates and closeout record."
          action={
            roleCan(role, "cycles_manage") ? (
              <Button onClick={() => openCycleForm()}>
                <Plus className="size-4" /> Start new cycle
              </Button>
            ) : null
          }
        />
        <div className="cycle-summary">
          <div>
            <span className="eyebrow">OPEN CYCLE</span>
            <strong>
              {data.cycles.find((item) => item.id === activeGroup.current_cycle_id)?.start_date ??
                "No open cycle"}
            </strong>
          </div>
          <Activity className="size-5" />
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cycle</TableHead>
                <TableHead>Start date</TableHead>
                <TableHead>End date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            {data.cycles.length ? (
              <TableBody>
                {data.cycles.map((cycle) => (
                  <TableRow key={cycle.id}>
                    <TableCell className="font-mono text-xs">
                      {cycle.id.slice(0, 8).toUpperCase()}
                    </TableCell>
                    <TableCell>{cycle.start_date}</TableCell>
                    <TableCell>{cycle.end_date || "—"}</TableCell>
                    <TableCell>
                      <StatusPill value={cycle.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={4}>No savings cycles have been started.</EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function PeoplePage() {
    const rows = data.roles;
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Officer invitations"
          detail="Draft, review and send a professional registration email, then track access."
        />
        <GroupInvitations
          groupId={activeGroup.id}
          groupName={activeGroup.name}
          onChanged={refreshGroup}
        />
        <SectionHeading
          title="Current group officers"
          detail="Change roles or remove access. A group always keeps at least one Administrator."
        />
        <div className="inline-note">
          <ShieldCheck className="size-4" /> Role permissions are checked against the group database
          for every saved action.
        </div>
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Group role</TableHead>
                <TableHead>Account reference</TableHead>
                <TableHead>Access scope</TableHead>
                <TableHead>Manage access</TableHead>
              </TableRow>
            </TableHeader>
            {rows.length ? (
              <TableBody>
                {rows.map((membership) => (
                  <TableRow key={membership.user_id}>
                    <TableCell>
                      <StatusPill value={roleName(membership.role)} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {membership.user_id === signedInUser.id
                        ? `${profile?.display_name || signedInUser.email} · You`
                        : `Account · ${membership.user_id.slice(0, 8)}`}
                    </TableCell>
                    <TableCell>Records for {activeGroup.name}</TableCell>
                    <TableCell>
                      {roleCan(role, "users_manage") && membership.user_id !== signedInUser.id ? (
                        <div className="role-select-wrap">
                          <select
                            aria-label={`Change role for ${membership.user_id}`}
                            className="role-select"
                            disabled={isLastAdministrator(
                              membership.role,
                              rows.filter((row) => row.role === "admin").length,
                            )}
                            value={membership.role}
                            onChange={(event) =>
                              void changeRole(membership, event.target.value as KasviaRole)
                            }
                          >
                            <option value="admin">Administrator</option>
                            <option value="treasurer">Treasurer</option>
                            <option value="secretary">Secretary</option>
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2" />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="ml-2"
                            disabled={isLastAdministrator(
                              membership.role,
                              rows.filter((row) => row.role === "admin").length,
                            )}
                            onClick={() => void removeOfficer(membership)}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {membership.user_id === signedInUser.id
                            ? "Account owner"
                            : "Managed by Admin"}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={4}>No officers are attached to this group yet.</EmptyRows>
            )}
          </Table>
        </div>
        <div className="role-key">
          <b>Administrator</b>
          <span>Full control, approvals, settings and records.</span>
          <b>Treasurer</b>
          <span>Daily financial entries, repayments and cash reporting.</span>
          <b>Secretary</b>
          <span>Member registration, meetings and attendance.</span>
        </div>
      </div>
    );
  }

  function AuditPage() {
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Activity history"
          detail="Changes to group records are retained for review."
        />
        <div className="data-table-wrap">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Area</TableHead>
                <TableHead>Reference</TableHead>
              </TableRow>
            </TableHeader>
            {data.audit.length ? (
              <TableBody>
                {data.audit.slice(0, 250).map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>
                      {new Date(record.created_at).toLocaleString("en-KE", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </TableCell>
                    <TableCell className="capitalize">{record.action}</TableCell>
                    <TableCell className="capitalize">{record.table_name}</TableCell>
                    <TableCell className="font-mono text-xs">{record.record_id || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            ) : (
              <EmptyRows columns={4}>
                Activity will appear here as group records are created or changed.
              </EmptyRows>
            )}
          </Table>
        </div>
      </div>
    );
  }

  function BackupPage() {
    const creating = backupCreating;
    const setCreating = setBackupCreating;
    async function createBackup() {
      if (!group) return;
      setCreating(true);
      try {
        const bundle = {
          __meta: {
            application: "KASVIA",
            group: activeGroup.name,
            exported_at: new Date().toISOString(),
            source: "Lovable Cloud",
          },
          group,
          records: {
            members: data.members,
            savings: data.savings,
            shares: data.shares,
            loans: data.loans,
            repayments: data.repayments,
            fines: data.fines,
            welfare: data.welfare,
            expenses: data.expenses,
            meetings: data.meetings,
            cycles: data.cycles,
            audit_history: data.audit,
          },
        };
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = `kasvia_${activeGroup.id}_${todayISO()}.json`;
        link.click();
        URL.revokeObjectURL(url);
        toast.success("Group backup downloaded.");
      } finally {
        setCreating(false);
      }
    }
    return (
      <div className="space-y-5">
        <SectionHeading
          title="Group backup"
          detail="Download a copy of this group’s records for secure safekeeping."
        />
        <div className="backup-export">
          <div className="backup-export-mark">
            <CloudDownload className="size-5" />
          </div>
          <div>
            <h2>Download group archive</h2>
            <p>
              Contains the member register, savings, shares, loan records, payments, fund entries,
              meetings and cycles. Sign-in credentials and access roles are not included.
            </p>
          </div>
          <Button onClick={() => void createBackup()} disabled={creating}>
            <Download className="size-4" /> {creating ? "Preparing…" : "Download backup"}
          </Button>
        </div>
        <div className="inline-note">
          <ShieldCheck className="size-4" /> This copy contains sensitive financial and personal
          information. Store it securely and share it only with authorized group officers.
        </div>
      </div>
    );
  }

  function SettingsPage() {
    const canEdit = roleCan(role, "settings_manage");
    const savings = (activeGroup.savings_settings ?? {}) as Record<string, unknown>;
    const loan = (activeGroup.loan_settings ?? {}) as Record<string, unknown>;

    return (
      <div className="settings-layout">
        <div className="settings-main">
          <SectionHeading
            title="Join another group"
            detail="Invited to a different group? Enter its one-time code."
          />
          <div className="mb-8">
            <InviteCodeForm />
          </div>
          <SectionHeading
            title="Savings & loan rules"
            detail={
              canEdit
                ? "These values guide new savings and loan records."
                : "Only Administrators can change group rules."
            }
          />
          {canEdit ? (
            <form className="settings-form" onSubmit={(event) => void saveGroupSettings(event)}>
              <div className="settings-section">
                <div className="settings-section-title">
                  <Wallet className="size-4" />
                  <span>Savings & shares</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    name="group_name"
                    label="Group name"
                    required
                    defaultValue={activeGroup.name}
                  />
                  <InputField
                    name="group_location"
                    label="Location"
                    defaultValue={activeGroup.location}
                  />
                  <InputField
                    name="min_weekly"
                    label="Minimum weekly savings (KSh)"
                    type="number"
                    min={0}
                    defaultValue={Number(savings["minWeekly"] ?? 100)}
                  />
                  <InputField
                    name="max_weekly"
                    label="Maximum weekly savings (KSh)"
                    type="number"
                    min={0}
                    placeholder="No limit"
                    defaultValue={String(savings["maxWeekly"] ?? "")}
                  />
                  <SelectField
                    name="meeting_frequency"
                    label="Meeting frequency"
                    choices={[
                      ["Weekly", "Weekly"],
                      ["Bi-weekly", "Bi-weekly"],
                      ["Monthly", "Monthly"],
                    ]}
                    defaultValue={String(savings["meetingFrequency"] ?? "Weekly")}
                  />
                  <InputField
                    name="share_value"
                    label="Value per share (KSh)"
                    type="number"
                    min={1}
                    defaultValue={Number(savings["shareValue"] ?? 100)}
                  />
                </div>
              </div>
              <div className="settings-section">
                <div className="settings-section-title">
                  <HandCoins className="size-4" />
                  <span>Loan rules</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    name="interest_rate"
                    label="Interest rate (%)"
                    type="number"
                    min={0}
                    step="0.1"
                    defaultValue={Number(loan["interestRate"] ?? 10)}
                  />
                  <SelectField
                    name="interest_method"
                    label="Interest method"
                    choices={[
                      ["Flat interest", "Flat interest"],
                      ["Declining balance", "Declining balance"],
                    ]}
                    defaultValue={String(loan["interestMethod"] ?? "Flat interest")}
                  />
                  <InputField
                    name="default_duration_months"
                    label="Default duration (months)"
                    type="number"
                    min={1}
                    defaultValue={Number(loan["defaultDurationMonths"] ?? 3)}
                  />
                  <InputField
                    name="max_loan_multiplier"
                    label="Loan limit · savings ×"
                    type="number"
                    min={1}
                    defaultValue={Number(loan["maxLoanMultiplier"] ?? 3)}
                  />
                </div>
              </div>
              <Button type="submit">
                <Check className="size-4" /> Save group rules
              </Button>
            </form>
          ) : null}
        </div>
        <div className="profile-panel">
          <div className="profile-panel-header">
            <span className="eyebrow">YOUR ACCOUNT</span>
            <CircleUserRound className="size-5" />
          </div>
          <form className="space-y-4" onSubmit={(event) => void saveProfile(event)}>
            <InputField
              name="display_name"
              label="Display name"
              defaultValue={profile?.display_name}
            />
            <InputField
              name="phone"
              label="Phone number"
              type="tel"
              defaultValue={profile?.phone}
            />
            <div className="space-y-2">
              <Label>Email address</Label>
              <Input value={signedInUser.email ?? ""} disabled />
            </div>
            <Button variant="outline" className="w-full" type="submit">
              Save profile
            </Button>
          </form>
          <Separator className="my-5" />
          <div className="profile-role-row">
            <ShieldCheck className="size-4" />
            <span>
              <b>{role ? roleName(role) : "Group member"}</b>
              <small>Assigned within {activeGroup.name}</small>
            </span>
          </div>
          <p className="profile-secure">
            <ShieldCheck className="size-4" /> Your profile and group records are stored securely in
            Lovable Cloud.
          </p>
        </div>
      </div>
    );
  }

  function Detail({ label, value }: { label: string; value: string }) {
    return (
      <div className="detail-cell">
        <span>{label}</span>
        <b>{value}</b>
      </div>
    );
  }
}
