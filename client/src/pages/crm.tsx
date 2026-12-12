import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  Users,
  Plus,
  Search,
  Trash2,
  Flame,
  SunDim,
  AlertCircle,
  TrendingUp,
  UserCheck,
  FileText,
  ExternalLink,
  MessageCircle,
  Check,
  Loader2,
  RotateCcw,
  ChevronsUpDown,
  ChevronDown,
  ChevronUp,
  CalendarClock,
  CalendarDays,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
// `toast` (not `useToast`) on purpose: useToast() subscribes the calling component to the
// global toast store, and the sheet has several editable cells per row.
import { toast } from "@/hooks/use-toast";
import type { InsertLead, Lead, LeadFollowUp, Patient, Treatment, UpdateLead } from "@shared/schema";
import { apiRequest, updateCachedLeads } from "@/lib/queryClient";
import { cn, extractPaginatedData } from "@/lib/utils";
import { format, parseISO } from "date-fns";

const LEAD_STATUS_OPTIONS: Array<{ value: Lead["status"]; label: string }> = [
  { value: "hot", label: "Hot" },
  { value: "warm", label: "Warm" },
  { value: "cold", label: "Cold" },
  { value: "lost", label: "Lost" },
  { value: "converted", label: "Converted" },
];

// Soft tinted pill + dot per status (works in light and dark themes)
const STATUS_STYLES: Record<Lead["status"], { pill: string; dot: string }> = {
  hot: {
    pill: "bg-red-500/10 text-red-700 ring-red-500/25 hover:bg-red-500/15 dark:text-red-400",
    dot: "bg-red-500",
  },
  warm: {
    pill: "bg-amber-500/10 text-amber-700 ring-amber-500/25 hover:bg-amber-500/15 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  cold: {
    pill: "bg-sky-500/10 text-sky-700 ring-sky-500/25 hover:bg-sky-500/15 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  lost: {
    pill: "bg-slate-500/10 text-slate-600 ring-slate-500/25 hover:bg-slate-500/15 dark:text-slate-400",
    dot: "bg-slate-400",
  },
  converted: {
    pill: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 hover:bg-emerald-500/15 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
};

interface PickerOption {
  value: string;
  label: string;
  dotClass?: string;
}

const STATUS_PICKER_OPTIONS: PickerOption[] = LEAD_STATUS_OPTIONS.map((opt) => ({
  value: opt.value,
  label: opt.label,
  dotClass: STATUS_STYLES[opt.value].dot,
}));
const NEW_ROW_STATUS_PICKER_OPTIONS = STATUS_PICKER_OPTIONS.filter((opt) => opt.value !== "converted");

const LEAD_SOURCE_OPTIONS: PickerOption[] = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "google", label: "Google" },
  { value: "website", label: "Website" },
  { value: "walk-in", label: "Walk-in" },
  { value: "call", label: "Call" },
  { value: "friend", label: "Friend" },
  { value: "referral", label: "Referral" },
  { value: "other", label: "Other" },
];

const FILTER_TABS: Array<{ value: string; label: string; dot?: string }> = [
  { value: "all", label: "All" },
  ...LEAD_STATUS_OPTIONS.map((opt) => ({
    value: opt.value as string,
    label: opt.label,
    dot: STATUS_STYLES[opt.value].dot,
  })),
];

// The sheet renders several inputs per row, so only the first rows are mounted; the rest load on demand.
const INITIAL_VISIBLE_ROWS = 50;
const LOAD_MORE_STEP = 100;

// #, Patient, Inquiry, Follow up 1, Follow up 2, More, Status, Source, Actions
const COLUMN_COUNT = 9;

const TH =
  "sticky top-0 z-10 h-10 whitespace-nowrap bg-muted px-3 text-left align-middle text-xs font-semibold text-muted-foreground border-b";
const TD = "px-2 py-1 align-middle border-b border-border/60";

// Placeholder that only appears when the row is hovered or the cell is focused, so empty rows stay clean
const QUIET_PLACEHOLDER =
  "placeholder:text-transparent group-hover:placeholder:text-muted-foreground/55 focus:placeholder:text-muted-foreground/55";

const todayString = () => format(new Date(), "yyyy-MM-dd");

function formatDisplayDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  try {
    return format(parseISO(value), "d MMM yyyy");
  } catch {
    return value;
  }
}

function normalizePhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return digits;
}

function validatePhone(phone: string): string | null {
  if (!phone) return null;
  if (!/^\d{10}$/.test(phone)) {
    return "Phone number must be 10 digits";
  }
  return null;
}

function normalizeFollowUps(lead: Lead): LeadFollowUp[] {
  if (lead.followUps && lead.followUps.length > 0) {
    return lead.followUps.map((f) => ({ date: f.date || "", note: f.note || "" }));
  }
  if (lead.followUp1 || lead.followUp2) {
    return [
      { date: "", note: lead.followUp1 || "" },
      ...(lead.followUp2 ? [{ date: "", note: lead.followUp2 }] : []),
    ];
  }
  return [];
}

// Drops trailing empty entries and mirrors the first two notes into the legacy columns.
function buildFollowUpPatch(list: LeadFollowUp[]): UpdateLead {
  const trimmed = [...list];
  while (
    trimmed.length > 0 &&
    !trimmed[trimmed.length - 1].date &&
    !trimmed[trimmed.length - 1].note
  ) {
    trimmed.pop();
  }
  return {
    followUps: trimmed,
    followUp1: trimmed[0]?.note || "",
    followUp2: trimmed[1]?.note || "",
  };
}

// Mirrors what the server stores for a PATCH so the optimistic cache entry matches the saved row.
function applyLeadPatch(lead: Lead, patch: UpdateLead): Lead {
  const next: Lead = { ...lead };
  if (patch.name !== undefined) next.name = patch.name;
  if (patch.phone !== undefined) next.phone = patch.phone || null;
  if (patch.status !== undefined) next.status = patch.status;
  if (patch.source !== undefined) next.source = patch.source || "other";
  if (patch.notes !== undefined) next.notes = patch.notes ?? "";
  if (patch.inquiryReason !== undefined) next.inquiryReason = patch.inquiryReason ?? "";
  if (patch.inquiryDate !== undefined) next.inquiryDate = patch.inquiryDate ?? "";
  if (patch.followUps !== undefined) {
    next.followUps = patch.followUps.map((f) => ({ date: f.date || "", note: f.note || "" }));
    next.followUp1 = next.followUps[0]?.note ?? "";
    next.followUp2 = next.followUps[1]?.note ?? "";
  } else {
    if (patch.followUp1 !== undefined) next.followUp1 = patch.followUp1 ?? "";
    if (patch.followUp2 !== undefined) next.followUp2 = patch.followUp2 ?? "";
  }
  if (patch.convertedPatientId !== undefined) next.convertedPatientId = patch.convertedPatientId;
  return next;
}

interface InlineCellInputProps {
  value: string;
  onCommit: (nextValue: string) => void;
  placeholder?: string;
  type?: "text" | "date" | "tel";
  className?: string;
  validate?: (val: string) => string | null;
  normalize?: (val: string) => string;
  requiredMessage?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  /** Called after the input loses focus (and any commit has run). */
  onDone?: () => void;
}

function InlineCellInput({
  value,
  onCommit,
  placeholder,
  type = "text",
  className,
  validate,
  normalize,
  requiredMessage,
  ariaLabel,
  autoFocus,
  onDone,
}: InlineCellInputProps) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const lastCommittedRef = useRef(value);

  useEffect(() => {
    setDraft(value);
    lastCommittedRef.current = value;
    setError(null);
  }, [value]);

  const commitValue = (rawVal: string) => {
    const normalized = normalize ? normalize(rawVal) : rawVal.trim();

    if (requiredMessage && !normalized) {
      setError(requiredMessage);
      setDraft(value);
      toast({
        title: "Invalid Value",
        description: requiredMessage,
        variant: "destructive",
      });
      return;
    }

    if (validate) {
      const validationError = validate(normalized);
      if (validationError) {
        setError(validationError);
        toast({
          title: "Invalid Input",
          description: validationError,
          variant: "destructive",
        });
        return;
      }
    }

    setError(null);
    setDraft(normalized);

    if (normalized !== lastCommittedRef.current) {
      lastCommittedRef.current = normalized;
      onCommit(normalized);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      cancelledRef.current = true;
      setDraft(value);
      setError(null);
      e.currentTarget.blur();
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type={type}
      value={draft}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      placeholder={placeholder}
      title={error || draft || placeholder}
      onChange={(e) => {
        const nextVal = e.target.value;
        setDraft(nextVal);
        if (error) setError(null);
        if (type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(nextVal)) {
          commitValue(nextVal);
        }
      }}
      onBlur={() => {
        if (cancelledRef.current) {
          cancelledRef.current = false;
        } else {
          commitValue(draft);
        }
        onDone?.();
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full h-9 px-2.5 text-sm bg-transparent border border-transparent rounded-none outline-none transition-colors",
        "hover:bg-muted/60 focus:bg-background focus:border-primary focus:ring-1 focus:ring-primary/30",
        "placeholder:text-muted-foreground/45",
        error && "border-destructive bg-destructive/5 focus:border-destructive",
        className
      )}
    />
  );
}

interface DateCellProps {
  value: string;
  onCommit: (nextValue: string) => void;
  ariaLabel: string;
  /** Empty dates stay invisible until the row is hovered or the cell is focused. */
  quiet?: boolean;
  emptyLabel?: string;
  className?: string;
}

// Shows a date as readable text ("5 Dec 2026"); the native date input only exists while editing.
// That removes the noisy "dd/mm/yyyy" boxes from every row and keeps the DOM small.
function DateCell({
  value,
  onCommit,
  ariaLabel,
  quiet = false,
  emptyLabel = "Add date",
  className,
}: DateCellProps) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <InlineCellInput
        type="date"
        value={value}
        ariaLabel={ariaLabel}
        autoFocus
        onDone={() => setEditing(false)}
        onCommit={onCommit}
        className={cn("h-5 rounded-md px-1.5 text-xs", className)}
      />
    );
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onFocus={() => setEditing(true)}
      onClick={() => setEditing(true)}
      className={cn(
        "inline-flex h-5 max-w-full items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors",
        "hover:bg-muted/60 hover:text-foreground focus-visible:ring-1 focus-visible:ring-primary/40",
        quiet && !value && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        className
      )}
    >
      <CalendarDays className="h-3 w-3 shrink-0 opacity-70" />
      <span className="truncate tabular-nums">{value ? formatDisplayDate(value) : emptyLabel}</span>
    </button>
  );
}

interface OptionPickerProps {
  value: string;
  options: ReadonlyArray<PickerOption>;
  onChange: (value: string) => void;
  ariaLabel: string;
  triggerClassName?: string;
}

// Status / source dropdown. Only the trigger is rendered until it is opened (Radix <Select>
// mounts every item of every row even while closed, which is what made the sheet heavy).
function OptionPicker({ value, options, onChange, ariaLabel, triggerClassName }: OptionPickerProps) {
  const [open, setOpen] = useState(false);
  const current = options.find((opt) => opt.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full px-2.5 text-xs font-medium outline-none transition-colors",
            "focus-visible:ring-2 focus-visible:ring-primary/40",
            triggerClassName
          )}
        >
          {current?.dotClass && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", current.dotClass)} />}
          <span className="truncate">{current?.label ?? value}</span>
          <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-44 p-1" align="start">
        <div role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setOpen(false);
                  if (!selected) onChange(opt.value);
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs outline-none hover:bg-accent focus-visible:bg-accent"
              >
                {opt.dotClass ? (
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", opt.dotClass)} />
                ) : null}
                <span className="flex-1 truncate">{opt.label}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const SOURCE_TRIGGER_CLASS = "rounded-md text-muted-foreground hover:bg-muted/70 hover:text-foreground";
const statusTriggerClass = (status: Lead["status"]) =>
  cn("ring-1 ring-inset", (STATUS_STYLES[status] ?? STATUS_STYLES.warm).pill);

interface InquiryReasonCellProps {
  value: string;
  treatments: Treatment[];
  onSelect: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  /** Hide the empty-state text/chevron until the row is hovered (used in the data rows). */
  quiet?: boolean;
}

function InquiryReasonCell({
  value,
  treatments,
  onSelect,
  placeholder = "Select or type...",
  ariaLabel,
  quiet = false,
}: InquiryReasonCellProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const trimmedSearch = search.trim();
  const searchLower = trimmedSearch.toLowerCase();
  const filteredTreatments = treatments.filter((t) =>
    t.name.toLowerCase().includes(searchLower)
  );
  const hasExactTreatmentMatch = treatments.some(
    (t) => t.name.toLowerCase() === searchLower
  );
  const showCustomOption = trimmedSearch.length > 0 && !hasExactTreatmentMatch;

  const handleChoose = (nextVal: string) => {
    setOpen(false);
    setSearch("");
    if (nextVal !== value) {
      onSelect(nextVal);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setSearch("");
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          title={value || placeholder}
          className={cn(
            "flex h-7 w-full items-center justify-between gap-1.5 rounded-md border border-transparent px-2 text-left text-[13px] outline-none transition-colors",
            "hover:bg-muted/60 focus:bg-background focus:border-primary focus:ring-1 focus:ring-primary/30"
          )}
        >
          <span className={cn("truncate", !value && "text-muted-foreground/60")}>
            {value ? (
              value
            ) : quiet ? (
              <>
                {/* a faint dash keeps the cell from looking broken; the prompt appears on hover */}
                <span className="text-muted-foreground/40 group-hover:hidden">—</span>
                <span className="hidden group-hover:inline">{placeholder}</span>
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-muted-foreground/60",
              quiet && !value && "opacity-0 group-hover:opacity-100"
            )}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search treatment or type text..."
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            {filteredTreatments.length === 0 && !showCustomOption && (
              <div className="py-5 px-3 text-center text-xs text-muted-foreground">
                No treatments found. Type above to enter custom text.
              </div>
            )}

            {filteredTreatments.length > 0 && (
              <CommandGroup heading="Treatments">
                {filteredTreatments.map((t) => {
                  const isSelected = value.toLowerCase() === t.name.toLowerCase();
                  return (
                    <CommandItem
                      key={t.id}
                      value={t.name}
                      onSelect={() => handleChoose(t.name)}
                      className="text-sm cursor-pointer"
                    >
                      <Check
                        className={cn(
                          "mr-1.5 h-3.5 w-3.5 shrink-0",
                          isSelected ? "opacity-100 text-primary" : "opacity-0"
                        )}
                      />
                      <span className="truncate">{t.name}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}

            {showCustomOption && (
              <>
                {filteredTreatments.length > 0 && <CommandSeparator />}
                <CommandGroup heading="Custom Text (Inquiry Only)">
                  <CommandItem
                    value={`__custom__:${trimmedSearch}`}
                    onSelect={() => handleChoose(trimmedSearch)}
                    className="text-sm cursor-pointer text-primary font-medium"
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Use &quot;{trimmedSearch}&quot;</span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}

            {value && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value="__clear__"
                    onSelect={() => handleChoose("")}
                    className="text-xs cursor-pointer text-muted-foreground"
                  >
                    <X className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                    <span>Clear reason</span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface NewRowState {
  name: string;
  phone: string;
  inquiryReason: string;
  inquiryDate: string;
  followUps: LeadFollowUp[];
  status: Lead["status"];
  source: string;
}

const createEmptyRowState = (): NewRowState => ({
  name: "",
  phone: "",
  inquiryReason: "",
  inquiryDate: todayString(),
  followUps: [],
  status: "warm",
  source: "other",
});

// Entry-row inputs keep a visible outline so they read as a form, unlike the borderless data cells.
const NEW_ROW_INPUT =
  "h-7 w-full rounded-md border border-border bg-background px-2 text-[13px] outline-none placeholder:text-muted-foreground/60 focus:border-primary focus:ring-1 focus:ring-primary/30";

interface NewLeadRowProps {
  inputRef: RefObject<HTMLInputElement>;
  treatments: Treatment[];
  isPending: boolean;
  onCreate: (data: InsertLead, onSuccess: () => void) => void;
}

// The draft lives in this component (not the page) so typing doesn't re-render every lead row.
const NewLeadRow = memo(function NewLeadRow({
  inputRef,
  treatments,
  isPending,
  onCreate,
}: NewLeadRowProps) {
  const [newRow, setNewRow] = useState<NewRowState>(createEmptyRowState);

  const handleAddNewRow = () => {
    const trimmedName = newRow.name.trim();
    if (!trimmedName) {
      toast({
        title: "Patient Name Required",
        description: "Please enter the patient name in the new entry row.",
        variant: "destructive",
      });
      inputRef.current?.focus();
      return;
    }

    const cleanedPhone = normalizePhoneInput(newRow.phone);
    const phoneErr = validatePhone(cleanedPhone);
    if (phoneErr) {
      toast({
        title: "Invalid Phone Number",
        description: phoneErr,
        variant: "destructive",
      });
      return;
    }

    const followUpPatch = buildFollowUpPatch(
      newRow.followUps.map((f) => ({ date: f.date || "", note: (f.note || "").trim() }))
    );

    onCreate(
      {
        name: trimmedName,
        phone: cleanedPhone,
        inquiryReason: newRow.inquiryReason.trim(),
        inquiryDate: newRow.inquiryDate || todayString(),
        followUp1: followUpPatch.followUp1 ?? "",
        followUp2: followUpPatch.followUp2 ?? "",
        followUps: followUpPatch.followUps ?? [],
        status: newRow.status,
        source: newRow.source,
        notes: "",
        convertedPatientId: null,
      },
      () => {
        setNewRow(createEmptyRowState());
        requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      }
    );
  };

  const updateNewRowFollowUp = (index: number, field: "date" | "note", value: string) => {
    setNewRow((prev) => {
      const next = prev.followUps.map((f) => ({ ...f }));
      while (next.length <= index) {
        next.push({ date: "", note: "" });
      }
      next[index] = { ...next[index], [field]: value };
      return { ...prev, followUps: next };
    });
  };

  const handleNewRowKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddNewRow();
    } else if (e.key === "Escape") {
      setNewRow(createEmptyRowState());
    }
  };

  const hasNewRowDraft =
    Boolean(newRow.name.trim()) ||
    Boolean(newRow.phone.trim()) ||
    Boolean(newRow.inquiryReason.trim()) ||
    newRow.followUps.some((f) => Boolean(f.date) || Boolean(f.note.trim()));

  const cell = cn(TD, "border-primary/25 bg-primary/[0.045]");

  return (
    <tr>
      <td className={cn(cell, "text-center")}>
        <Badge
          variant="outline"
          className="border-primary/40 bg-primary/10 px-1.5 py-0 text-[10px] font-semibold text-primary"
        >
          NEW
        </Badge>
      </td>
      <td className={cell}>
        <div className="flex flex-col gap-1">
          <input
            ref={inputRef}
            type="text"
            value={newRow.name}
            onChange={(e) => setNewRow((r) => ({ ...r, name: e.target.value }))}
            onKeyDown={handleNewRowKeyDown}
            placeholder="Patient name"
            aria-label="New patient name"
            className={cn(NEW_ROW_INPUT, "font-medium")}
          />
          <input
            type="tel"
            value={newRow.phone}
            onChange={(e) => setNewRow((r) => ({ ...r, phone: e.target.value }))}
            onKeyDown={handleNewRowKeyDown}
            placeholder="10-digit number"
            aria-label="New patient phone number"
            className={cn(NEW_ROW_INPUT, "tabular-nums")}
          />
        </div>
      </td>
      <td className={cell}>
        <div className="flex flex-col gap-1">
          <div className="rounded-md border border-border bg-background">
            <InquiryReasonCell
              value={newRow.inquiryReason}
              treatments={treatments}
              placeholder="Select or type reason"
              ariaLabel="New reason for inquiry"
              onSelect={(val) => setNewRow((r) => ({ ...r, inquiryReason: val }))}
            />
          </div>
          <DateCell
            value={newRow.inquiryDate}
            ariaLabel="New inquiry date"
            emptyLabel="Inquiry date"
            onCommit={(val) => setNewRow((r) => ({ ...r, inquiryDate: val }))}
          />
        </div>
      </td>
      {[0, 1].map((idx) => {
        const fu = newRow.followUps[idx] || { date: "", note: "" };
        return (
          <td key={`new-fu-${idx}`} className={cell}>
            <div className="flex flex-col gap-1">
              <input
                type="text"
                value={fu.note}
                onChange={(e) => updateNewRowFollowUp(idx, "note", e.target.value)}
                onKeyDown={handleNewRowKeyDown}
                placeholder={`Follow-up ${idx + 1} note`}
                aria-label={`New follow up ${idx + 1} note`}
                className={NEW_ROW_INPUT}
              />
              <DateCell
                value={fu.date}
                ariaLabel={`New follow up ${idx + 1} date`}
                emptyLabel="Follow-up date"
                onCommit={(val) => updateNewRowFollowUp(idx, "date", val)}
              />
            </div>
          </td>
        );
      })}
      <td className={cn(cell, "text-xs text-muted-foreground/70")}>After saving</td>
      <td className={cell}>
        <OptionPicker
          value={newRow.status}
          options={NEW_ROW_STATUS_PICKER_OPTIONS}
          ariaLabel="New lead status"
          onChange={(val) => setNewRow((r) => ({ ...r, status: val as Lead["status"] }))}
          triggerClassName={statusTriggerClass(newRow.status)}
        />
      </td>
      <td className={cell}>
        <OptionPicker
          value={newRow.source}
          options={LEAD_SOURCE_OPTIONS}
          ariaLabel="New lead source"
          onChange={(val) => setNewRow((r) => ({ ...r, source: val }))}
          triggerClassName="rounded-md border border-border bg-background text-foreground hover:bg-muted/60"
        />
      </td>
      <td className={cn(cell, "text-right whitespace-nowrap")}>
        <div className="inline-flex items-center gap-1">
          <Button
            size="sm"
            className="h-7 gap-1 px-3 text-xs"
            disabled={isPending}
            onClick={handleAddNewRow}
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add
          </Button>
          {hasNewRowDraft && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              title="Clear new row"
              onClick={() => setNewRow(createEmptyRowState())}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
});

interface ExtraFollowUpsPanelProps {
  lead: Lead;
  extraFollowUps: LeadFollowUp[];
  onCommit: (lead: Lead, index: number, field: "date" | "note", value: string) => void;
  onAppend: (lead: Lead, date: string, note: string) => void;
  onRemove: (lead: Lead, index: number) => void;
  onClose: (leadId: string) => void;
}

// Only mounted while a row is expanded; its draft state is local so typing here is cheap.
function ExtraFollowUpsPanel({
  lead,
  extraFollowUps,
  onCommit,
  onAppend,
  onRemove,
  onClose,
}: ExtraFollowUpsPanelProps) {
  const [draft, setDraft] = useState({ date: todayString(), note: "" });
  const nextFuNumber = 2 + extraFollowUps.length + 1;

  const submit = () => {
    const trimmedNote = draft.note.trim();
    if (!trimmedNote && !draft.date) {
      toast({
        title: "Follow-Up Details Required",
        description: "Enter a date or follow-up note before adding.",
        variant: "destructive",
      });
      return;
    }
    onAppend(lead, draft.date, trimmedNote);
    setDraft({ date: todayString(), note: "" });
  };

  return (
    <tr className="bg-primary/[0.03]">
      <td colSpan={COLUMN_COUNT} className="border-b p-0">
        <div className="ml-12 space-y-2.5 border-l-2 border-l-primary px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CalendarClock className="h-4 w-4 text-primary" />
              <span>Additional follow-ups for {lead.name}</span>
              <Badge variant="outline" className="text-[10px] font-medium">
                {extraFollowUps.length} saved
              </Badge>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs text-muted-foreground"
              onClick={() => onClose(lead.id)}
            >
              Close
            </Button>
          </div>

          {extraFollowUps.length > 0 && (
            <div className="grid max-w-3xl gap-1.5">
              {extraFollowUps.map((fu, offsetIdx) => {
                const actualIdx = offsetIdx + 2;
                return (
                  <div
                    key={`${lead.id}-extra-fu-${actualIdx}`}
                    className="flex items-center overflow-hidden rounded-md border bg-background"
                  >
                    <span className="flex h-9 shrink-0 items-center border-r bg-primary/5 px-2.5 text-[11px] font-semibold tracking-wide text-primary">
                      FU {actualIdx + 1}
                    </span>
                    <div className="w-[140px] shrink-0 border-r">
                      <DateCell
                        value={fu.date || ""}
                        ariaLabel={`Follow up ${actualIdx + 1} date for ${lead.name}`}
                        emptyLabel="Add date"
                        className="h-9 w-full justify-start rounded-none px-2.5 text-[13px]"
                        onCommit={(val) => onCommit(lead, actualIdx, "date", val)}
                      />
                    </div>
                    <div className="min-w-[200px] flex-1">
                      <InlineCellInput
                        value={fu.note || ""}
                        placeholder={`Follow up ${actualIdx + 1} note...`}
                        ariaLabel={`Follow up ${actualIdx + 1} note for ${lead.name}`}
                        onCommit={(val) => onCommit(lead, actualIdx, "note", val)}
                      />
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 shrink-0 rounded-none border-l text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title={`Delete Follow Up ${actualIdx + 1}`}
                      onClick={() => onRemove(lead, actualIdx)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Next Follow Up for this specific lead */}
          <div className="flex max-w-3xl items-center overflow-hidden rounded-md border border-primary/30 bg-background">
            <span className="flex h-9 shrink-0 items-center border-r bg-emerald-500/10 px-2.5 text-[11px] font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
              + FU {nextFuNumber}
            </span>
            <div className="w-[140px] shrink-0 border-r">
              <DateCell
                value={draft.date}
                ariaLabel={`New follow up ${nextFuNumber} date for ${lead.name}`}
                emptyLabel="Pick date"
                className="h-9 w-full justify-start rounded-none px-2.5 text-[13px]"
                onCommit={(val) => setDraft((d) => ({ ...d, date: val }))}
              />
            </div>
            <input
              type="text"
              autoFocus={extraFollowUps.length === 0}
              value={draft.note}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={`Add Follow Up ${nextFuNumber} note for ${lead.name}...`}
              aria-label={`New follow up ${nextFuNumber} note for ${lead.name}`}
              className="h-9 min-w-[200px] flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground/60"
            />
            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0 gap-1 rounded-none px-3 text-xs"
              onClick={submit}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
      </td>
    </tr>
  );
}

interface LeadRowProps {
  lead: Lead;
  index: number;
  isExpanded: boolean;
  treatments: Treatment[];
  onPatch: (id: string, patch: UpdateLead) => void;
  onFollowUpCommit: (lead: Lead, index: number, field: "date" | "note", value: string) => void;
  onFollowUpAppend: (lead: Lead, date: string, note: string) => void;
  onFollowUpRemove: (lead: Lead, index: number) => void;
  onToggleExpanded: (leadId: string) => void;
  onConvert: (lead: Lead) => void;
  onViewPatient: (patientId: string) => void;
  onReminder: (lead: Lead) => void;
  onNotes: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
}

const ACTION_BUTTON = "h-7 w-7 text-muted-foreground";

// Memoized: an edit only changes one lead object (the cache patch keeps every other lead's
// identity), so only that row re-renders instead of the whole sheet.
const LeadRow = memo(function LeadRow({
  lead,
  index,
  isExpanded,
  treatments,
  onPatch,
  onFollowUpCommit,
  onFollowUpAppend,
  onFollowUpRemove,
  onToggleExpanded,
  onConvert,
  onViewPatient,
  onReminder,
  onNotes,
  onDelete,
}: LeadRowProps) {
  const normalizedFollowUps = normalizeFollowUps(lead);
  const extraFollowUps = normalizedFollowUps.slice(2);
  const latestExtra = extraFollowUps[extraFollowUps.length - 1];

  return (
    <>
      <tr className={cn("group transition-colors hover:bg-muted/40", isExpanded && "bg-primary/[0.03]")}>
        <td className={cn(TD, "w-11 text-center text-[11px] tabular-nums text-muted-foreground")}>
          {index + 1}
        </td>

        <td className={TD}>
          <div className="flex flex-col">
            <InlineCellInput
              value={lead.name}
              requiredMessage="Patient name cannot be empty"
              ariaLabel={`Patient name for ${lead.name}`}
              className="h-7 rounded-md px-2 text-[13px] font-medium text-foreground"
              onCommit={(val) => onPatch(lead.id, { name: val })}
            />
            <InlineCellInput
              type="tel"
              value={lead.phone || ""}
              placeholder="Add number"
              ariaLabel={`Phone number for ${lead.name}`}
              normalize={normalizePhoneInput}
              validate={validatePhone}
              className={cn("h-5 rounded-md px-2 text-xs tabular-nums text-muted-foreground", QUIET_PLACEHOLDER)}
              onCommit={(val) => onPatch(lead.id, { phone: val || null })}
            />
          </div>
        </td>

        <td className={TD}>
          <div className="flex flex-col">
            <InquiryReasonCell
              value={lead.inquiryReason || ""}
              treatments={treatments}
              placeholder="Add reason"
              quiet
              ariaLabel={`Reason for inquiry for ${lead.name}`}
              onSelect={(val) => onPatch(lead.id, { inquiryReason: val })}
            />
            <DateCell
              value={lead.inquiryDate || ""}
              ariaLabel={`Date for ${lead.name}`}
              emptyLabel="Inquiry date"
              quiet
              onCommit={(val) => onPatch(lead.id, { inquiryDate: val })}
            />
          </div>
        </td>

        {[0, 1].map((fuIdx) => {
          const fu = normalizedFollowUps[fuIdx] || { date: "", note: "" };
          return (
            <td key={`${lead.id}-fu-${fuIdx}`} className={TD}>
              <div className="flex flex-col">
                <InlineCellInput
                  value={fu.note || ""}
                  placeholder="Add note"
                  ariaLabel={`Follow up ${fuIdx + 1} note for ${lead.name}`}
                  className={cn("h-7 rounded-md px-2 text-[13px]", QUIET_PLACEHOLDER)}
                  onCommit={(val) => onFollowUpCommit(lead, fuIdx, "note", val)}
                />
                <DateCell
                  value={fu.date || ""}
                  ariaLabel={`Follow up ${fuIdx + 1} date for ${lead.name}`}
                  emptyLabel="Follow-up date"
                  quiet
                  onCommit={(val) => onFollowUpCommit(lead, fuIdx, "date", val)}
                />
              </div>
            </td>
          );
        })}

        <td className={TD}>
          <button
            type="button"
            onClick={() => onToggleExpanded(lead.id)}
            title={
              extraFollowUps.length > 0
                ? `Latest: ${latestExtra?.note || latestExtra?.date || ""}`
                : "Add Follow Up 3+"
            }
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs outline-none transition-colors",
              "focus-visible:ring-2 focus-visible:ring-primary/40",
              extraFollowUps.length > 0
                ? "bg-primary/10 font-medium text-primary hover:bg-primary/15"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              extraFollowUps.length === 0 &&
                !isExpanded &&
                "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            )}
          >
            {extraFollowUps.length > 0 ? (
              <span>+{extraFollowUps.length} more</span>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </>
            )}
            {isExpanded ? (
              <ChevronUp className="h-3 w-3 opacity-70" />
            ) : (
              <ChevronDown className="h-3 w-3 opacity-70" />
            )}
          </button>
        </td>

        <td className={TD}>
          <OptionPicker
            value={lead.status}
            options={STATUS_PICKER_OPTIONS}
            ariaLabel={`Status for ${lead.name}`}
            onChange={(val) => onPatch(lead.id, { status: val as Lead["status"] })}
            triggerClassName={statusTriggerClass(lead.status)}
          />
        </td>

        <td className={TD}>
          <OptionPicker
            value={lead.source || "other"}
            options={LEAD_SOURCE_OPTIONS}
            ariaLabel={`Source for ${lead.name}`}
            onChange={(val) => onPatch(lead.id, { source: val })}
            triggerClassName={SOURCE_TRIGGER_CLASS}
          />
        </td>

        <td className={cn(TD, "text-right whitespace-nowrap")}>
          <div className="inline-flex items-center gap-0.5 opacity-70 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            {lead.status !== "converted" ? (
              <Button
                size="icon"
                variant="ghost"
                className={cn(ACTION_BUTTON, "hover:bg-emerald-500/10 hover:text-emerald-600")}
                title="Convert to Patient"
                onClick={() => onConvert(lead)}
              >
                <UserCheck className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                size="icon"
                variant="ghost"
                className={cn(ACTION_BUTTON, "text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700")}
                title="View Patient Profile"
                onClick={() => lead.convertedPatientId && onViewPatient(lead.convertedPatientId)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className={cn(ACTION_BUTTON, "hover:bg-green-500/10 hover:text-green-600")}
              title="Send WhatsApp Reminder"
              disabled={!lead.phone}
              onClick={() => onReminder(lead)}
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className={cn(
                ACTION_BUTTON,
                "hover:bg-primary/10 hover:text-primary",
                lead.notes && "text-primary"
              )}
              title={lead.notes ? `Notes: ${lead.notes}` : "Add / View Extra Notes"}
              onClick={() => onNotes(lead)}
            >
              <FileText className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className={cn(ACTION_BUTTON, "hover:bg-destructive/10 hover:text-destructive")}
              title="Delete Row"
              onClick={() => onDelete(lead)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </td>
      </tr>
      {isExpanded && (
        <ExtraFollowUpsPanel
          lead={lead}
          extraFollowUps={extraFollowUps}
          onCommit={onFollowUpCommit}
          onAppend={onFollowUpAppend}
          onRemove={onFollowUpRemove}
          onClose={onToggleExpanded}
        />
      )}
    </>
  );
});

interface StatTileProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tone: string;
  className?: string;
  children?: ReactNode;
}

function StatTile({ icon, label, value, tone, className, children }: StatTileProps) {
  return (
    <div className={cn("flex items-center gap-3 bg-card p-4", className)}>
      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tone)}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-semibold leading-tight tabular-nums">{value}</div>
        {children}
      </div>
    </div>
  );
}

export default function CRM() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const newPatientInputRef = useRef<HTMLInputElement>(null);
  const setLocationRef = useRef(setLocation);
  setLocationRef.current = setLocation;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ROWS);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);
  const [reminderLead, setReminderLead] = useState<Lead | null>(null);
  const [reminderDate, setReminderDate] = useState(todayString());
  const [reminderTime, setReminderTime] = useState("");
  const [notesLead, setNotesLead] = useState<Lead | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [pendingUpdatesCount, setPendingUpdatesCount] = useState(0);
  const [expandedLeadIds, setExpandedLeadIds] = useState<Record<string, boolean>>({});

  const sendWhatsAppReminder = () => {
    if (!reminderLead) return;

    let dateStr = "";
    try {
      dateStr = format(new Date(reminderDate), "d MMMM yyyy");
    } catch {
      dateStr = reminderDate;
    }

    let timeStr = reminderTime;
    try {
      const [hours, minutes] = reminderTime.split(":");
      const hour = parseInt(hours, 10);
      const ampm = hour >= 12 ? "PM" : "AM";
      const hour12 = hour % 12 || 12;
      timeStr = `${hour12}:${minutes} ${ampm}`;
    } catch (e) {
      console.error("Time parsing error", e);
    }

    const message = `Hello ${reminderLead.name},

This is a friendly reminder for your upcoming appointment scheduled on ${dateStr} at ${timeStr} at Primecare Skin & Health.

Please arrive 10 minutes early. We look forward to seeing you!

Warm regards,
Primecare Skin & Health`;

    const encodedMessage = encodeURIComponent(message);
    let phone = (reminderLead.phone || "").replace(/\D/g, "");
    if (phone.length === 10) {
      phone = "91" + phone;
    }
    const whatsappUrl = `https://wa.me/${phone}?text=${encodedMessage}`;
    window.open(whatsappUrl, "_blank");
    setReminderLead(null);
  };

  const getPreviewMessage = () => {
    if (!reminderLead) return "";
    let dateStr = "";
    try {
      dateStr = format(new Date(reminderDate), "d MMMM yyyy");
    } catch {
      dateStr = reminderDate;
    }

    let timeStr = reminderTime;
    if (reminderTime) {
      try {
        const [hours, minutes] = reminderTime.split(":");
        const hour = parseInt(hours, 10);
        const ampm = hour >= 12 ? "PM" : "AM";
        const hour12 = hour % 12 || 12;
        timeStr = `${hour12}:${minutes} ${ampm}`;
      } catch {
        // fallback
      }
    } else {
      timeStr = "[Time]";
    }

    return `Hello ${reminderLead.name},

This is a friendly reminder for your upcoming appointment scheduled on ${dateStr} at ${timeStr} at Primecare Skin & Health.

Please arrive 10 minutes early. We look forward to seeing you!

Warm regards,
Primecare Skin & Health`;
  };

  // Fetch leads
  const { data: leadsResponse, isLoading } = useQuery({
    queryKey: ["/api/leads"],
  });
  const leads = useMemo(() => extractPaginatedData<Lead>(leadsResponse), [leadsResponse]);

  // Fetch treatments for Reason for Inquiry dropdown
  const { data: treatmentsResponse } = useQuery({
    queryKey: ["/api/treatments"],
  });
  // Memoized so the (memoized) rows don't re-render because of a fresh array every render
  const treatments = useMemo(
    () =>
      [...extractPaginatedData<Treatment>(treatmentsResponse)].sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    [treatmentsResponse]
  );

  const createMutation = useMutation({
    mutationFn: async (data: InsertLead) => {
      const res = await apiRequest("POST", "/api/leads", data);
      return (await res.json()) as Lead;
    },
    onSuccess: (created) => {
      // The list is sorted newest-first, so the new lead goes on top. No refetch needed.
      updateCachedLeads((list) => [created, ...list.filter((l) => l.id !== created.id)]);
      toast({
        title: "Row Added",
        description: `${created.name} added to CRM sheet.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Add Lead",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const inlineUpdateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateLead }) => {
      const res = await apiRequest("PATCH", `/api/leads/${id}`, patch);
      return (await res.json()) as Lead;
    },
    onMutate: async ({ id, patch }) => {
      setPendingUpdatesCount((c) => c + 1);
      await queryClient.cancelQueries({ queryKey: ["/api/leads"] });
      const previous = queryClient.getQueryData(["/api/leads"]);
      updateCachedLeads((list) =>
        list.map((item) => (item.id === id ? applyLeadPatch(item, patch) : item))
      );
      return { previous };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["/api/leads"], context.previous);
      }
      // Only a failed save needs the server's copy of the list to resync with.
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Failed to Save Cell",
        description: error.message,
        variant: "destructive",
      });
    },
    onSettled: () => {
      setPendingUpdatesCount((c) => Math.max(0, c - 1));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/leads/${id}`);
    },
    onSuccess: (_data, id) => {
      updateCachedLeads((list) => list.filter((l) => l.id !== id));
      toast({
        title: "Lead Deleted",
        description: "The row has been removed from CRM.",
      });
      setDeletingLead(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Delete Lead",
        description: error.message,
        variant: "destructive",
      });
      setDeletingLead(null);
    },
  });

  const convertMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/leads/${id}/convert`);
      return (await res.json()) as { lead: Lead; patient: Patient };
    },
    onSuccess: (data) => {
      updateCachedLeads((list) => list.map((l) => (l.id === data.lead.id ? data.lead : l)));
      queryClient.invalidateQueries({ queryKey: ["/api/patients"] });
      toast({
        title: "Lead Converted successfully!",
        description: `${data.patient.name} has been registered as a patient.`,
        action: (
          <Button
            size="sm"
            variant="outline"
            className="border-primary text-primary hover:bg-primary hover:text-white"
            onClick={() => setLocation(`/patient/${data.patient.id}`)}
          >
            View Patient
          </Button>
        ),
      });
      setConvertingLead(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Conversion Failed",
        description: error.message,
        variant: "destructive",
      });
      setConvertingLead(null);
    },
  });

  // ---- Stable callbacks handed to the memoized rows ----
  const { mutate: mutateInlineUpdate } = inlineUpdateMutation;
  const { mutate: mutateCreate } = createMutation;

  const handleCreate = useCallback(
    (data: InsertLead, onSuccess: () => void) => {
      mutateCreate(data, { onSuccess });
    },
    [mutateCreate]
  );

  const patchLead = useCallback(
    (id: string, patch: UpdateLead) => {
      mutateInlineUpdate({ id, patch });
    },
    [mutateInlineUpdate]
  );

  // Follow-up edits start from the cached copy of the lead so quick consecutive edits don't clobber each other.
  const getCurrentFollowUps = useCallback(
    (lead: Lead) => {
      const cached = extractPaginatedData<Lead>(queryClient.getQueryData(["/api/leads"])).find(
        (l) => l.id === lead.id
      );
      return normalizeFollowUps(cached || lead);
    },
    [queryClient]
  );

  const commitLeadFollowUp = useCallback(
    (lead: Lead, index: number, field: "date" | "note", value: string) => {
      const list = getCurrentFollowUps(lead);
      while (list.length <= index) {
        list.push({ date: "", note: "" });
      }
      list[index] = { ...list[index], [field]: value };
      patchLead(lead.id, buildFollowUpPatch(list));
    },
    [getCurrentFollowUps, patchLead]
  );

  const appendLeadFollowUp = useCallback(
    (lead: Lead, date: string, note: string) => {
      const list = getCurrentFollowUps(lead);
      while (list.length < 2) {
        list.push({ date: "", note: "" });
      }
      list.push({ date, note });
      patchLead(lead.id, buildFollowUpPatch(list));
    },
    [getCurrentFollowUps, patchLead]
  );

  const removeLeadFollowUp = useCallback(
    (lead: Lead, index: number) => {
      const list = getCurrentFollowUps(lead);
      if (index < 2 || index >= list.length) return;
      list.splice(index, 1);
      patchLead(lead.id, buildFollowUpPatch(list));
    },
    [getCurrentFollowUps, patchLead]
  );

  const toggleLeadExpanded = useCallback((leadId: string) => {
    setExpandedLeadIds((prev) => ({ ...prev, [leadId]: !prev[leadId] }));
  }, []);

  const viewPatient = useCallback((patientId: string) => {
    setLocationRef.current(`/patient/${patientId}`);
  }, []);

  const openReminder = useCallback((lead: Lead) => {
    setReminderLead(lead);
    setReminderDate(todayString());
    setReminderTime("");
  }, []);

  const openNotes = useCallback((lead: Lead) => {
    setNotesLead(lead);
    setNotesDraft(lead.notes || "");
  }, []);

  // Metrics calculations
  const { totalLeads, statusCounts, conversionRate } = useMemo(() => {
    const counts: Record<string, number> = { all: leads.length };
    for (const lead of leads) {
      counts[lead.status] = (counts[lead.status] ?? 0) + 1;
    }
    const total = leads.length;
    return {
      totalLeads: total,
      statusCounts: counts,
      conversionRate: total > 0 ? Math.round(((counts.converted ?? 0) / total) * 100) : 0,
    };
  }, [leads]);

  // Filtered leads list. The query is deferred so typing stays responsive while the list filters.
  const deferredSearch = useDeferredValue(searchQuery);
  const filteredLeads = useMemo(() => {
    const q = deferredSearch.toLowerCase().trim();
    return leads.filter((lead) => {
      const matchesSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        (lead.phone && lead.phone.includes(q)) ||
        (lead.inquiryReason && lead.inquiryReason.toLowerCase().includes(q)) ||
        (lead.followUp1 && lead.followUp1.toLowerCase().includes(q)) ||
        (lead.followUp2 && lead.followUp2.toLowerCase().includes(q)) ||
        (lead.followUps &&
          lead.followUps.some(
            (f) =>
              (f.note && f.note.toLowerCase().includes(q)) ||
              (f.date && f.date.includes(q))
          )) ||
        (lead.notes && lead.notes.toLowerCase().includes(q));
      const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [leads, deferredSearch, statusFilter]);

  const visibleLeads = useMemo(
    () => filteredLeads.slice(0, visibleCount),
    [filteredLeads, visibleCount]
  );
  const hiddenCount = filteredLeads.length - visibleLeads.length;
  const isSaving = pendingUpdatesCount > 0 || createMutation.isPending;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Lead Sheet</h1>
            <p className="text-sm text-muted-foreground">
              Track patient inquiries, follow-ups and conversions.
            </p>
          </div>
        </div>
        <Button
          onClick={() => {
            newPatientInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            newPatientInputRef.current?.focus();
          }}
          className="gap-2 self-start shadow-sm md:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Inline Entry
        </Button>
      </div>

      {/* Metrics strip */}
      <Card className="overflow-hidden shadow-sm">
        <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-5">
          <StatTile
            icon={<Users className="h-4 w-4" />}
            label="Total leads"
            value={totalLeads}
            tone="bg-primary/10 text-primary"
          />
          <StatTile
            icon={<Flame className="h-4 w-4" />}
            label="Hot"
            value={statusCounts.hot ?? 0}
            tone="bg-red-500/10 text-red-600 dark:text-red-400"
          />
          <StatTile
            icon={<SunDim className="h-4 w-4" />}
            label="Warm"
            value={statusCounts.warm ?? 0}
            tone="bg-amber-500/10 text-amber-600 dark:text-amber-400"
          />
          <StatTile
            icon={<UserCheck className="h-4 w-4" />}
            label="Converted"
            value={statusCounts.converted ?? 0}
            tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          />
          <StatTile
            icon={<TrendingUp className="h-4 w-4" />}
            label="Conversion rate"
            value={`${conversionRate}%`}
            tone="bg-sky-500/10 text-sky-600 dark:text-sky-400"
            className="col-span-2 lg:col-span-1"
          >
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-sky-500" style={{ width: `${conversionRate}%` }} />
            </div>
          </StatTile>
        </div>
      </Card>

      {/* Sheet */}
      <Card className="overflow-hidden shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b px-4 py-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold">Inquiry &amp; follow-up sheet</h2>
            <p className="text-xs text-muted-foreground">
              Showing {filteredLeads.length} of {totalLeads} leads • Click any cell to edit directly
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {isSaving ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Auto-saved
              </span>
            )}
            <span className="hidden text-muted-foreground/70 md:inline">
              Tab: next cell • Enter: save • Esc: cancel
            </span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b bg-muted/20 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search patient, number, reason or follow-up..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(INITIAL_VISIBLE_ROWS);
              }}
              className="h-9 bg-background pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setVisibleCount(INITIAL_VISIBLE_ROWS);
                  }}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium outline-none transition-colors",
                    "focus-visible:ring-2 focus-visible:ring-primary/40",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {tab.dot && <span className={cn("h-1.5 w-1.5 rounded-full", tab.dot)} />}
                  {tab.label}
                  <span className={cn("tabular-nums", active ? "opacity-80" : "opacity-60")}>
                    {statusCounts[tab.value] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <div className="max-h-[72vh] overflow-auto">
            <table className="w-full min-w-[1160px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cn(TH, "w-11 px-2 text-center")}>#</th>
                  <th className={cn(TH, "min-w-[176px]")}>Patient</th>
                  <th className={cn(TH, "min-w-[168px]")}>Inquiry</th>
                  <th className={cn(TH, "min-w-[168px]")}>Follow-up 1</th>
                  <th className={cn(TH, "min-w-[168px]")}>Follow-up 2</th>
                  <th className={cn(TH, "w-[112px]")}>Follow-up 3+</th>
                  <th className={cn(TH, "w-[112px]")}>Status</th>
                  <th className={cn(TH, "w-[104px]")}>Source</th>
                  <th className={cn(TH, "w-[136px] text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {/* Quick Inline Entry Row */}
                <NewLeadRow
                  inputRef={newPatientInputRef}
                  treatments={treatments}
                  isPending={createMutation.isPending}
                  onCreate={handleCreate}
                />

                {/* Existing Leads Inline Rows */}
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMN_COUNT} className="py-14 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <Users className="h-10 w-10 text-muted-foreground/30" />
                        <p className="font-medium">No matching leads</p>
                        <p className="text-xs">
                          Use the NEW row above to add a patient inquiry directly, or adjust your search/filter.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleLeads.map((lead, idx) => (
                    <LeadRow
                      key={lead.id}
                      lead={lead}
                      index={idx}
                      isExpanded={Boolean(expandedLeadIds[lead.id])}
                      treatments={treatments}
                      onPatch={patchLead}
                      onFollowUpCommit={commitLeadFollowUp}
                      onFollowUpAppend={appendLeadFollowUp}
                      onFollowUpRemove={removeLeadFollowUp}
                      onToggleExpanded={toggleLeadExpanded}
                      onConvert={setConvertingLead}
                      onViewPatient={viewPatient}
                      onReminder={openReminder}
                      onNotes={openNotes}
                      onDelete={setDeletingLead}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {hiddenCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              Showing {visibleLeads.length} of {filteredLeads.length} rows
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setVisibleCount((c) => c + LOAD_MORE_STEP)}
              >
                Show {Math.min(LOAD_MORE_STEP, hiddenCount)} more
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setVisibleCount(filteredLeads.length)}
              >
                Show all
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Extra Notes Dialog */}
      <Dialog open={notesLead !== null} onOpenChange={(open) => !open && setNotesLead(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Notes for {notesLead?.name}</DialogTitle>
            <DialogDescription>
              Additional remarks or detailed conversation history.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            placeholder="Write additional notes..."
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNotesLead(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!notesLead) return;
                inlineUpdateMutation.mutate({
                  id: notesLead.id,
                  patch: { notes: notesDraft.trim() },
                });
                setNotesLead(null);
              }}
            >
              Save Notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Lead Confirmation */}
      <AlertDialog open={deletingLead !== null} onOpenChange={(open) => !open && setDeletingLead(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete lead <strong>{deletingLead?.name}</strong> from the CRM database.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingLead && deleteMutation.mutate(deletingLead.id)}
            >
              Delete Lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Convert Lead Confirmation */}
      <AlertDialog open={convertingLead !== null} onOpenChange={(open) => !open && setConvertingLead(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <UserCheck className="w-6 h-6 text-emerald-500" />
              Convert Lead to Patient
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3 pt-2">
              <p>
                You are about to register <strong>{convertingLead?.name}</strong> (Phone:{" "}
                {convertingLead?.phone || "None"}) as a permanent patient in Clinic Care.
              </p>
              {!convertingLead?.phone ? (
                <div className="bg-destructive/10 p-3 rounded-lg border border-destructive/20 flex gap-3 text-sm text-destructive font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    This lead cannot be converted to a patient because they do not have a phone number.
                    Please enter a 10-digit phone number inline in the Number cell first.
                  </div>
                </div>
              ) : (
                <div className="bg-muted p-3.5 rounded-lg border flex gap-3 text-sm text-foreground">
                  <FileText className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">What will happen?</p>
                    <ul className="list-disc pl-4 mt-1 text-muted-foreground space-y-0.5">
                      <li>A patient record will be created instantly.</li>
                      <li>This lead&apos;s status will be marked as &quot;Converted&quot;.</li>
                      <li>The patient profile will be linked to this lead.</li>
                    </ul>
                  </div>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={!convertingLead?.phone}
              onClick={() => convertingLead && convertMutation.mutate(convertingLead.id)}
            >
              Convert &amp; Register
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* WhatsApp Reminder Dialog */}
      <Dialog open={reminderLead !== null} onOpenChange={(open) => !open && setReminderLead(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <MessageCircle className="w-5 h-5 text-green-500 fill-green-500/10" />
              Send Appointment Reminder
            </DialogTitle>
            <DialogDescription>
              Set the scheduled date and time to generate a WhatsApp reminder for{" "}
              <strong>{reminderLead?.name}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Date
                </label>
                <Input
                  type="date"
                  value={reminderDate}
                  onChange={(e) => setReminderDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Time
                </label>
                <Input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Message Preview
              </label>
              <div className="bg-muted/60 border rounded-lg p-3.5 text-sm whitespace-pre-wrap text-foreground font-mono leading-relaxed max-h-[220px] overflow-y-auto">
                {getPreviewMessage()}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => setReminderLead(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-green-600 text-white hover:bg-green-700 gap-1.5"
              disabled={!reminderTime}
              onClick={sendWhatsAppReminder}
            >
              <MessageCircle className="w-4 h-4" />
              Send via WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
