import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  Users,
  Plus,
  Search,
  Trash2,
  Flame,
  SunDim,
  Snowflake,
  AlertCircle,
  TrendingUp,
  UserCheck,
  FileText,
  ExternalLink,
  MessageCircle,
  Check,
  Loader2,
  RotateCcw,
  TableProperties,
  ChevronsUpDown,
  ChevronDown,
  ChevronUp,
  CalendarClock,
  X,
} from "lucide-react";
import { Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useToast } from "@/hooks/use-toast";
import type { InsertLead, Lead, LeadFollowUp, Patient, Treatment, UpdateLead } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { cn, extractPaginatedData } from "@/lib/utils";
import { format } from "date-fns";

const LEAD_STATUS_OPTIONS: Array<{ value: Lead["status"]; label: string }> = [
  { value: "hot", label: "Hot" },
  { value: "warm", label: "Warm" },
  { value: "cold", label: "Cold" },
  { value: "lost", label: "Lost" },
  { value: "converted", label: "Converted" },
];

const LEAD_SOURCE_OPTIONS = [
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
}: InlineCellInputProps) {
  const { toast } = useToast();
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
          return;
        }
        commitValue(draft);
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full h-9 px-2.5 text-sm bg-transparent border border-transparent rounded-none outline-none transition-colors",
        "hover:bg-muted/40 focus:bg-background focus:border-primary focus:ring-1 focus:ring-primary/30",
        "placeholder:text-muted-foreground/45",
        error && "border-destructive bg-destructive/5 focus:border-destructive",
        className
      )}
    />
  );
}

interface InquiryReasonCellProps {
  value: string;
  treatments: Treatment[];
  onSelect: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

function InquiryReasonCell({
  value,
  treatments,
  onSelect,
  placeholder = "Select or type...",
  ariaLabel,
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
            "w-full h-9 px-2.5 text-sm bg-transparent border border-transparent rounded-none outline-none transition-colors",
            "flex items-center justify-between gap-1.5 text-left",
            "hover:bg-muted/40 focus:bg-background focus:border-primary focus:ring-1 focus:ring-primary/30"
          )}
        >
          <span className={cn("truncate", !value && "text-muted-foreground/55")}>
            {value || placeholder}
          </span>
          <ChevronsUpDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground/60" />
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
  inquiryDate: format(new Date(), "yyyy-MM-dd"),
  followUps: [],
  status: "warm",
  source: "other",
});

export default function CRM() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const newPatientInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [newRow, setNewRow] = useState<NewRowState>(createEmptyRowState);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);
  const [reminderLead, setReminderLead] = useState<Lead | null>(null);
  const [reminderDate, setReminderDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [reminderTime, setReminderTime] = useState("");
  const [notesLead, setNotesLead] = useState<Lead | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [pendingUpdatesCount, setPendingUpdatesCount] = useState(0);
  const [expandedLeadIds, setExpandedLeadIds] = useState<Record<string, boolean>>({});
  const [extraDrafts, setExtraDrafts] = useState<Record<string, { date: string; note: string }>>({});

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
  const leads = extractPaginatedData<Lead>(leadsResponse);

  // Fetch treatments for Reason for Inquiry dropdown
  const { data: treatmentsResponse } = useQuery({
    queryKey: ["/api/treatments"],
  });
  const treatments = [...extractPaginatedData<Treatment>(treatmentsResponse)].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const createMutation = useMutation({
    mutationFn: async (data: InsertLead) => {
      const res = await apiRequest("POST", "/api/leads", data);
      return (await res.json()) as Lead;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      setNewRow(createEmptyRowState());
      toast({
        title: "Row Added",
        description: `${created.name} added to CRM sheet.`,
      });
      requestAnimationFrame(() => {
        newPatientInputRef.current?.focus();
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
      const previous = queryClient.getQueryData(["/api/leads"]);

      queryClient.setQueryData(["/api/leads"], (old: any) => {
        if (!old) return old;
        const applyPatch = (list: Lead[]) =>
          list.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...patch,
                  phone: patch.phone !== undefined ? patch.phone || null : item.phone,
                  inquiryReason:
                    patch.inquiryReason !== undefined
                      ? patch.inquiryReason ?? ""
                      : item.inquiryReason,
                  inquiryDate:
                    patch.inquiryDate !== undefined
                      ? patch.inquiryDate ?? ""
                      : item.inquiryDate,
                  followUp1:
                    patch.followUp1 !== undefined
                      ? patch.followUp1 ?? ""
                      : item.followUp1,
                  followUp2:
                    patch.followUp2 !== undefined
                      ? patch.followUp2 ?? ""
                      : item.followUp2,
                  followUps:
                    patch.followUps !== undefined
                      ? patch.followUps.map((f) => ({
                          date: f.date || "",
                          note: f.note || "",
                        }))
                      : item.followUps,
                }
              : item
          );

        if (Array.isArray(old)) {
          return applyPatch(old);
        }
        if (old && typeof old === "object" && Array.isArray(old.data)) {
          return { ...old, data: applyPatch(old.data) };
        }
        return old;
      });

      await queryClient.cancelQueries({ queryKey: ["/api/leads"] });

      return { previous };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["/api/leads"], context.previous);
      }
      toast({
        title: "Failed to Save Cell",
        description: error.message,
        variant: "destructive",
      });
    },
    onSettled: () => {
      setPendingUpdatesCount((c) => Math.max(0, c - 1));
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/leads/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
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

  const handleAddNewRow = () => {
    const trimmedName = newRow.name.trim();
    if (!trimmedName) {
      toast({
        title: "Patient Name Required",
        description: "Please enter the patient name in the new entry row.",
        variant: "destructive",
      });
      newPatientInputRef.current?.focus();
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

    const cleanedFollowUps = newRow.followUps.map((f) => ({
      date: f.date || "",
      note: (f.note || "").trim(),
    }));
    while (
      cleanedFollowUps.length > 0 &&
      !cleanedFollowUps[cleanedFollowUps.length - 1].date &&
      !cleanedFollowUps[cleanedFollowUps.length - 1].note
    ) {
      cleanedFollowUps.pop();
    }

    createMutation.mutate({
      name: trimmedName,
      phone: cleanedPhone,
      inquiryReason: newRow.inquiryReason.trim(),
      inquiryDate: newRow.inquiryDate || format(new Date(), "yyyy-MM-dd"),
      followUp1: cleanedFollowUps[0]?.note || "",
      followUp2: cleanedFollowUps[1]?.note || "",
      followUps: cleanedFollowUps,
      status: newRow.status,
      source: newRow.source,
      notes: "",
      convertedPatientId: null,
    });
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

  const getNormalizedLeadFollowUps = (lead: Lead): LeadFollowUp[] => {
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
  };

  const commitLeadFollowUp = (
    lead: Lead,
    index: number,
    field: "date" | "note",
    value: string
  ) => {
    const cachedLeads = extractPaginatedData<Lead>(queryClient.getQueryData(["/api/leads"]));
    const currentLead = cachedLeads.find((l) => l.id === lead.id) || lead;
    const baseFollowUps = getNormalizedLeadFollowUps(currentLead);

    while (baseFollowUps.length <= index) {
      baseFollowUps.push({ date: "", note: "" });
    }
    baseFollowUps[index] = { ...baseFollowUps[index], [field]: value };

    while (
      baseFollowUps.length > 0 &&
      !baseFollowUps[baseFollowUps.length - 1].date &&
      !baseFollowUps[baseFollowUps.length - 1].note
    ) {
      baseFollowUps.pop();
    }

    inlineUpdateMutation.mutate({
      id: lead.id,
      patch: {
        followUps: baseFollowUps,
        followUp1: baseFollowUps[0]?.note || "",
        followUp2: baseFollowUps[1]?.note || "",
      },
    });
  };

  const appendExtraFollowUp = (lead: Lead) => {
    const draft = extraDrafts[lead.id] || {
      date: format(new Date(), "yyyy-MM-dd"),
      note: "",
    };
    const trimmedNote = draft.note.trim();
    if (!trimmedNote && !draft.date) {
      toast({
        title: "Follow-Up Details Required",
        description: "Enter a date or follow-up note before adding.",
        variant: "destructive",
      });
      return;
    }

    const cachedLeads = extractPaginatedData<Lead>(queryClient.getQueryData(["/api/leads"]));
    const currentLead = cachedLeads.find((l) => l.id === lead.id) || lead;
    const baseFollowUps = getNormalizedLeadFollowUps(currentLead);
    while (baseFollowUps.length < 2) {
      baseFollowUps.push({ date: "", note: "" });
    }
    baseFollowUps.push({ date: draft.date || "", note: trimmedNote });

    inlineUpdateMutation.mutate({
      id: lead.id,
      patch: {
        followUps: baseFollowUps,
        followUp1: baseFollowUps[0]?.note || "",
        followUp2: baseFollowUps[1]?.note || "",
      },
    });

    setExtraDrafts((prev) => ({
      ...prev,
      [lead.id]: { date: format(new Date(), "yyyy-MM-dd"), note: "" },
    }));
  };

  const removeLeadFollowUp = (lead: Lead, index: number) => {
    const cachedLeads = extractPaginatedData<Lead>(queryClient.getQueryData(["/api/leads"]));
    const currentLead = cachedLeads.find((l) => l.id === lead.id) || lead;
    const baseFollowUps = getNormalizedLeadFollowUps(currentLead);
    if (index < 2 || index >= baseFollowUps.length) return;

    baseFollowUps.splice(index, 1);
    while (
      baseFollowUps.length > 0 &&
      !baseFollowUps[baseFollowUps.length - 1].date &&
      !baseFollowUps[baseFollowUps.length - 1].note
    ) {
      baseFollowUps.pop();
    }

    inlineUpdateMutation.mutate({
      id: lead.id,
      patch: {
        followUps: baseFollowUps,
        followUp1: baseFollowUps[0]?.note || "",
        followUp2: baseFollowUps[1]?.note || "",
      },
    });
  };

  const toggleLeadExpanded = (leadId: string) => {
    setExpandedLeadIds((prev) => ({ ...prev, [leadId]: !prev[leadId] }));
    setExtraDrafts((prev) =>
      prev[leadId]
        ? prev
        : { ...prev, [leadId]: { date: format(new Date(), "yyyy-MM-dd"), note: "" } }
    );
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

  // Metrics calculations
  const totalLeads = leads.length;
  const hotLeads = leads.filter((l) => l.status === "hot").length;
  const warmLeads = leads.filter((l) => l.status === "warm").length;
  const convertedLeads = leads.filter((l) => l.status === "converted").length;
  const conversionRate = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

  // Filtered leads list
  const filteredLeads = leads.filter((lead) => {
    const q = searchQuery.toLowerCase().trim();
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

  const getStatusTriggerClass = (status: Lead["status"]) => {
    switch (status) {
      case "hot":
        return "text-red-600 bg-red-500/10 border-red-500/25";
      case "warm":
        return "text-amber-600 bg-amber-500/10 border-amber-500/25";
      case "cold":
        return "text-blue-600 bg-blue-500/10 border-blue-500/25";
      case "lost":
        return "text-gray-600 bg-gray-500/10 border-gray-500/25";
      case "converted":
        return "text-emerald-600 bg-emerald-500/10 border-emerald-500/25";
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-[1600px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="w-7 h-7 text-primary" />
            CRM Lead Sheet
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Fast inline spreadsheet entry for patient inquiries, follow-ups, and conversions.
          </p>
        </div>
        <Button
          onClick={() => {
            newPatientInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            newPatientInputRef.current?.focus();
          }}
          className="gap-2 self-start md:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Inline Entry
        </Button>
      </div>

      {/* Metrics Section */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="shadow-sm border-l-4 border-l-primary">
          <CardHeader className="p-3.5 pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">Total Leads</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-2xl font-bold">{totalLeads}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-red-500">
          <CardHeader className="p-3.5 pb-1">
            <CardTitle className="text-xs font-medium text-red-500 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 fill-current" />
              Hot Leads
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-2xl font-bold text-red-500">{hotLeads}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-amber-500">
          <CardHeader className="p-3.5 pb-1">
            <CardTitle className="text-xs font-medium text-amber-600 flex items-center gap-1">
              <SunDim className="w-3.5 h-3.5" />
              Warm Leads
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-2xl font-bold text-amber-600">{warmLeads}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-emerald-500">
          <CardHeader className="p-3.5 pb-1">
            <CardTitle className="text-xs font-medium text-emerald-600 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" />
              Converted
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-2xl font-bold text-emerald-600">{convertedLeads}</div>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-l-4 border-l-blue-500 col-span-2 lg:col-span-1">
          <CardHeader className="p-3.5 pb-1">
            <CardTitle className="text-xs font-medium text-blue-600 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              Conversion Rate
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0">
            <div className="text-2xl font-bold text-blue-600">{conversionRate}%</div>
            <div className="w-full bg-secondary h-1.5 rounded-full mt-1.5 overflow-hidden">
              <div className="bg-blue-500 h-full" style={{ width: `${conversionRate}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter */}
      <Card className="shadow-sm">
        <CardContent className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search patient, number, reason for inquiry, or follow-up..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground shrink-0">Status:</span>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40 h-9">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="hot">Hot</SelectItem>
                <SelectItem value="warm">Warm</SelectItem>
                <SelectItem value="cold">Cold</SelectItem>
                <SelectItem value="lost">Lost</SelectItem>
                <SelectItem value="converted">Converted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Inline Spreadsheet Table */}
      <Card className="shadow-sm overflow-hidden">
        <CardHeader className="border-b bg-card/60 px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TableProperties className="w-5 h-5 text-primary" />
              <div>
                <CardTitle className="text-base">Inquiry & Follow-Up Sheet</CardTitle>
                <CardDescription className="text-xs">
                  Showing {filteredLeads.length} of {totalLeads} leads • Click any cell to edit directly
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
              {pendingUpdatesCount > 0 || createMutation.isPending ? (
                <span className="inline-flex items-center gap-1.5 text-primary font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <Check className="w-3.5 h-3.5" />
                  Auto-saved
                </span>
              )}
              <span className="hidden md:inline text-muted-foreground/60">
                | Tab: next cell • Enter: save • Esc: cancel
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="border-collapse">
                <TableHeader>
                  <TableRow className="bg-muted/60 hover:bg-muted/60 border-b">
                    <TableHead className="w-11 h-9 px-2 text-center text-[11px] font-bold uppercase tracking-wider border-r">
                      #
                    </TableHead>
                    <TableHead className="min-w-[175px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Patient
                    </TableHead>
                    <TableHead className="min-w-[130px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Number
                    </TableHead>
                    <TableHead className="min-w-[170px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Reason for Inquiry
                    </TableHead>
                    <TableHead className="min-w-[138px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Inquiry Date
                    </TableHead>
                    {[0, 1].map((idx) => (
                      <TableHead
                        key={`fu-header-${idx}`}
                        className="min-w-[270px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>Follow Up {idx + 1}</span>
                          <span className="text-[10px] font-medium text-muted-foreground/80 normal-case">
                            Date | Note
                          </span>
                        </div>
                      </TableHead>
                    ))}
                    <TableHead className="min-w-[165px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Follow Up 3+
                    </TableHead>
                    <TableHead className="min-w-[115px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Status
                    </TableHead>
                    <TableHead className="min-w-[115px] h-9 px-2.5 text-[11px] font-bold uppercase tracking-wider border-r">
                      Source
                    </TableHead>
                    <TableHead className="min-w-[145px] h-9 px-2.5 text-right text-[11px] font-bold uppercase tracking-wider">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* Quick Inline Entry Row */}
                  <TableRow className="bg-primary/[0.04] hover:bg-primary/[0.06] border-b-2 border-b-primary/20">
                    <TableCell className="p-0 text-center border-r">
                      <Badge
                        variant="outline"
                        className="text-[10px] px-1.5 py-0 font-semibold border-primary/40 text-primary bg-primary/10"
                      >
                        NEW
                      </Badge>
                    </TableCell>
                    <TableCell className="p-0 border-r">
                      <input
                        ref={newPatientInputRef}
                        type="text"
                        value={newRow.name}
                        onChange={(e) => setNewRow((r) => ({ ...r, name: e.target.value }))}
                        onKeyDown={handleNewRowKeyDown}
                        placeholder="Patient name..."
                        aria-label="New patient name"
                        className="w-full h-9 px-2.5 text-sm font-medium bg-transparent outline-none focus:bg-background focus:ring-1 focus:ring-primary/40 placeholder:text-muted-foreground/60"
                      />
                    </TableCell>
                    <TableCell className="p-0 border-r">
                      <input
                        type="tel"
                        value={newRow.phone}
                        onChange={(e) => setNewRow((r) => ({ ...r, phone: e.target.value }))}
                        onKeyDown={handleNewRowKeyDown}
                        placeholder="10-digit number"
                        aria-label="New patient phone number"
                        className="w-full h-9 px-2.5 text-sm bg-transparent outline-none focus:bg-background focus:ring-1 focus:ring-primary/40 placeholder:text-muted-foreground/60"
                      />
                    </TableCell>
                    <TableCell className="p-0 border-r">
                      <InquiryReasonCell
                        value={newRow.inquiryReason}
                        treatments={treatments}
                        placeholder="Select or type reason..."
                        ariaLabel="New reason for inquiry"
                        onSelect={(val) => setNewRow((r) => ({ ...r, inquiryReason: val }))}
                      />
                    </TableCell>
                    <TableCell className="p-0 border-r">
                      <input
                        type="date"
                        value={newRow.inquiryDate}
                        onChange={(e) => setNewRow((r) => ({ ...r, inquiryDate: e.target.value }))}
                        onKeyDown={handleNewRowKeyDown}
                        aria-label="New inquiry date"
                        className="w-full h-9 px-2 text-sm bg-transparent outline-none focus:bg-background focus:ring-1 focus:ring-primary/40"
                      />
                    </TableCell>
                    {[0, 1].map((idx) => {
                      const fu = newRow.followUps[idx] || { date: "", note: "" };
                      return (
                        <TableCell key={`new-fu-${idx}`} className="p-0 border-r">
                          <div className="flex items-center">
                            <input
                              type="date"
                              value={fu.date}
                              onChange={(e) =>
                                updateNewRowFollowUp(idx, "date", e.target.value)
                              }
                              onKeyDown={handleNewRowKeyDown}
                              aria-label={`New follow up ${idx + 1} date`}
                              className="w-[125px] shrink-0 h-9 px-2 text-xs bg-transparent border-r border-border/50 outline-none focus:bg-background focus:ring-1 focus:ring-primary/40"
                            />
                            <input
                              type="text"
                              value={fu.note}
                              onChange={(e) =>
                                updateNewRowFollowUp(idx, "note", e.target.value)
                              }
                              onKeyDown={handleNewRowKeyDown}
                              placeholder={`Follow up ${idx + 1}...`}
                              aria-label={`New follow up ${idx + 1} note`}
                              className="flex-1 min-w-[140px] h-9 px-2.5 text-sm bg-transparent outline-none focus:bg-background focus:ring-1 focus:ring-primary/40 placeholder:text-muted-foreground/60"
                            />
                          </div>
                        </TableCell>
                      );
                    })}
                    <TableCell className="p-1.5 border-r text-[11px] text-muted-foreground/70">
                      Per-row after save
                    </TableCell>
                    <TableCell className="p-1 border-r">
                      <Select
                        value={newRow.status}
                        onValueChange={(val) =>
                          setNewRow((r) => ({ ...r, status: val as Lead["status"] }))
                        }
                      >
                        <SelectTrigger
                          className={cn(
                            "h-7 text-xs font-medium border px-2",
                            getStatusTriggerClass(newRow.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEAD_STATUS_OPTIONS.filter((o) => o.value !== "converted").map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="p-1 border-r">
                      <Select
                        value={newRow.source}
                        onValueChange={(val) => setNewRow((r) => ({ ...r, source: val }))}
                      >
                        <SelectTrigger className="h-7 text-xs px-2 bg-background/70">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEAD_SOURCE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="p-1 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          className="h-7 px-2.5 text-xs gap-1"
                          disabled={createMutation.isPending}
                          onClick={handleAddNewRow}
                        >
                          {createMutation.isPending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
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
                            <RotateCcw className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>

                  {/* Existing Leads Inline Rows */}
                  {filteredLeads.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="py-12 text-center text-muted-foreground"
                      >
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <Users className="w-10 h-10 text-muted-foreground/30" />
                          <p className="font-medium">No matching leads</p>
                          <p className="text-xs">
                            Use the NEW row above to add a patient inquiry directly, or adjust your search/filter.
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredLeads.map((lead, idx) => {
                      const normalizedFollowUps = getNormalizedLeadFollowUps(lead);
                      const extraFollowUps = normalizedFollowUps.slice(2);
                      const isExpanded = Boolean(expandedLeadIds[lead.id]);
                      const latestExtra = extraFollowUps[extraFollowUps.length - 1];
                      const nextFuNumber = 2 + extraFollowUps.length + 1;
                      const extraDraft = extraDrafts[lead.id] || {
                        date: format(new Date(), "yyyy-MM-dd"),
                        note: "",
                      };

                      return (
                        <Fragment key={lead.id}>
                          <TableRow
                            className={cn(
                              "hover:bg-muted/20 border-b",
                              isExpanded && "bg-primary/[0.03] border-b-0"
                            )}
                          >
                            <TableCell className="p-0 text-center text-xs text-muted-foreground font-mono border-r bg-muted/20">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="p-0 border-r">
                              <InlineCellInput
                                value={lead.name}
                                requiredMessage="Patient name cannot be empty"
                                ariaLabel={`Patient name for ${lead.name}`}
                                className="font-medium text-foreground"
                                onCommit={(val) =>
                                  inlineUpdateMutation.mutate({ id: lead.id, patch: { name: val } })
                                }
                              />
                            </TableCell>
                            <TableCell className="p-0 border-r">
                              <InlineCellInput
                                type="tel"
                                value={lead.phone || ""}
                                placeholder="10-digit number"
                                ariaLabel={`Phone number for ${lead.name}`}
                                normalize={normalizePhoneInput}
                                validate={validatePhone}
                                onCommit={(val) =>
                                  inlineUpdateMutation.mutate({
                                    id: lead.id,
                                    patch: { phone: val || null },
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell className="p-0 border-r">
                              <InquiryReasonCell
                                value={lead.inquiryReason || ""}
                                treatments={treatments}
                                placeholder="Select or type..."
                                ariaLabel={`Reason for inquiry for ${lead.name}`}
                                onSelect={(val) =>
                                  inlineUpdateMutation.mutate({
                                    id: lead.id,
                                    patch: { inquiryReason: val },
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell className="p-0 border-r">
                              <InlineCellInput
                                type="date"
                                value={lead.inquiryDate || ""}
                                ariaLabel={`Date for ${lead.name}`}
                                onCommit={(val) =>
                                  inlineUpdateMutation.mutate({
                                    id: lead.id,
                                    patch: { inquiryDate: val },
                                  })
                                }
                              />
                            </TableCell>
                            {[0, 1].map((fuIdx) => {
                              const fu = normalizedFollowUps[fuIdx] || { date: "", note: "" };
                              return (
                                <TableCell key={`${lead.id}-fu-${fuIdx}`} className="p-0 border-r">
                                  <div className="flex items-center">
                                    <div className="w-[125px] shrink-0 border-r border-border/40">
                                      <InlineCellInput
                                        type="date"
                                        value={fu.date || ""}
                                        ariaLabel={`Follow up ${fuIdx + 1} date for ${lead.name}`}
                                        className="px-2 text-xs"
                                        onCommit={(val) =>
                                          commitLeadFollowUp(lead, fuIdx, "date", val)
                                        }
                                      />
                                    </div>
                                    <div className="flex-1 min-w-[140px]">
                                      <InlineCellInput
                                        value={fu.note || ""}
                                        placeholder={`Follow up ${fuIdx + 1}...`}
                                        ariaLabel={`Follow up ${fuIdx + 1} note for ${lead.name}`}
                                        onCommit={(val) =>
                                          commitLeadFollowUp(lead, fuIdx, "note", val)
                                        }
                                      />
                                    </div>
                                  </div>
                                </TableCell>
                              );
                            })}
                            <TableCell className="p-1 border-r">
                              <Button
                                type="button"
                                variant={extraFollowUps.length > 0 || isExpanded ? "secondary" : "ghost"}
                                size="sm"
                                onClick={() => toggleLeadExpanded(lead.id)}
                                className={cn(
                                  "w-full h-7 px-2 text-xs justify-between gap-1.5 font-normal",
                                  extraFollowUps.length > 0
                                    ? "bg-primary/10 text-primary hover:bg-primary/15 border border-primary/20"
                                    : "text-muted-foreground hover:text-foreground"
                                )}
                                title="View or add Follow Up 3+ for this patient"
                              >
                                <span className="flex items-center gap-1 truncate">
                                  {extraFollowUps.length > 0 ? (
                                    <>
                                      <Badge
                                        variant="default"
                                        className="h-4 px-1 text-[10px] font-semibold shrink-0"
                                      >
                                        FU {2 + extraFollowUps.length}
                                      </Badge>
                                      <span className="truncate">
                                        {latestExtra?.note || latestExtra?.date || "View"}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3.5 h-3.5 shrink-0" />
                                      <span>Add FU 3</span>
                                    </>
                                  )}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                )}
                              </Button>
                            </TableCell>
                        <TableCell className="p-1 border-r">
                          <Select
                            value={lead.status}
                            onValueChange={(val) =>
                              inlineUpdateMutation.mutate({
                                id: lead.id,
                                patch: { status: val as Lead["status"] },
                              })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                "h-7 text-xs font-medium border px-2",
                                getStatusTriggerClass(lead.status)
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {LEAD_STATUS_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                  {opt.value === "hot" && "🔥 "}
                                  {opt.value === "warm" && "☀️ "}
                                  {opt.value === "cold" && "❄️ "}
                                  {opt.value === "lost" && "❌ "}
                                  {opt.value === "converted" && "✅ "}
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="p-1 border-r">
                          <Select
                            value={lead.source || "other"}
                            onValueChange={(val) =>
                              inlineUpdateMutation.mutate({
                                id: lead.id,
                                patch: { source: val },
                              })
                            }
                          >
                            <SelectTrigger className="h-7 text-xs px-2 bg-transparent border-transparent hover:border-border">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {LEAD_SOURCE_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="p-1 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            {lead.status !== "converted" ? (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-emerald-600 hover:bg-emerald-500/15 hover:text-emerald-700"
                                title="Convert to Patient"
                                onClick={() => setConvertingLead(lead)}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                              </Button>
                            ) : (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-emerald-600 hover:bg-emerald-500/15 hover:text-emerald-700"
                                title="View Patient Profile"
                                onClick={() =>
                                  lead.convertedPatientId &&
                                  setLocation(`/patient/${lead.convertedPatientId}`)
                                }
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-500/10"
                              title="Send WhatsApp Reminder"
                              disabled={!lead.phone}
                              onClick={() => {
                                setReminderLead(lead);
                                setReminderDate(format(new Date(), "yyyy-MM-dd"));
                                setReminderTime("");
                              }}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className={cn(
                                "h-7 w-7",
                                lead.notes
                                  ? "text-primary hover:bg-primary/10"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                              title={lead.notes ? `Notes: ${lead.notes}` : "Add / View Extra Notes"}
                              onClick={() => {
                                setNotesLead(lead);
                                setNotesDraft(lead.notes || "");
                              }}
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                              title="Delete Row"
                              onClick={() => setDeletingLead(lead)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow className="bg-muted/20 hover:bg-muted/20 border-b">
                          <TableCell colSpan={11} className="p-0">
                            <div className="px-4 py-3 pl-10 border-l-4 border-l-primary space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                                  <CalendarClock className="w-4 h-4 text-primary" />
                                  <span>Additional Follow-Ups for {lead.name}</span>
                                  <Badge variant="outline" className="text-[10px] font-medium">
                                    {extraFollowUps.length} saved
                                  </Badge>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-2 text-xs text-muted-foreground"
                                  onClick={() => toggleLeadExpanded(lead.id)}
                                >
                                  Close
                                </Button>
                              </div>

                              {extraFollowUps.length > 0 && (
                                <div className="grid gap-1.5 max-w-3xl">
                                  {extraFollowUps.map((fu, offsetIdx) => {
                                    const actualIdx = offsetIdx + 2;
                                    return (
                                      <div
                                        key={`${lead.id}-extra-fu-${actualIdx}`}
                                        className="flex items-center bg-background border rounded-md overflow-hidden"
                                      >
                                        <span className="px-2.5 h-9 flex items-center text-[11px] font-bold uppercase tracking-wider text-primary bg-primary/5 border-r shrink-0">
                                          FU {actualIdx + 1}
                                        </span>
                                        <div className="w-[132px] shrink-0 border-r">
                                          <InlineCellInput
                                            type="date"
                                            value={fu.date || ""}
                                            ariaLabel={`Follow up ${actualIdx + 1} date for ${lead.name}`}
                                            className="px-2 text-xs"
                                            onCommit={(val) =>
                                              commitLeadFollowUp(lead, actualIdx, "date", val)
                                            }
                                          />
                                        </div>
                                        <div className="flex-1 min-w-[200px]">
                                          <InlineCellInput
                                            value={fu.note || ""}
                                            placeholder={`Follow up ${actualIdx + 1} note...`}
                                            ariaLabel={`Follow up ${actualIdx + 1} note for ${lead.name}`}
                                            onCommit={(val) =>
                                              commitLeadFollowUp(lead, actualIdx, "note", val)
                                            }
                                          />
                                        </div>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="h-9 w-9 rounded-none border-l text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                                          title={`Delete Follow Up ${actualIdx + 1}`}
                                          onClick={() => removeLeadFollowUp(lead, actualIdx)}
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </Button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Add Next Follow Up for this specific lead */}
                              <div className="flex items-center bg-background border border-primary/30 rounded-md overflow-hidden max-w-3xl">
                                <span className="px-2.5 h-9 flex items-center text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-500/10 border-r shrink-0">
                                  + FU {nextFuNumber}
                                </span>
                                <input
                                  type="date"
                                  value={extraDraft.date}
                                  onChange={(e) =>
                                    setExtraDrafts((prev) => ({
                                      ...prev,
                                      [lead.id]: { ...extraDraft, date: e.target.value },
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      appendExtraFollowUp(lead);
                                    }
                                  }}
                                  aria-label={`New follow up ${nextFuNumber} date for ${lead.name}`}
                                  className="w-[132px] shrink-0 h-9 px-2 text-xs bg-transparent border-r outline-none focus:bg-muted/20"
                                />
                                <input
                                  type="text"
                                  autoFocus={extraFollowUps.length === 0}
                                  value={extraDraft.note}
                                  onChange={(e) =>
                                    setExtraDrafts((prev) => ({
                                      ...prev,
                                      [lead.id]: { ...extraDraft, note: e.target.value },
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      appendExtraFollowUp(lead);
                                    }
                                  }}
                                  placeholder={`Add Follow Up ${nextFuNumber} note for ${lead.name}...`}
                                  aria-label={`New follow up ${nextFuNumber} note for ${lead.name}`}
                                  className="flex-1 min-w-[200px] h-9 px-2.5 text-sm bg-transparent outline-none placeholder:text-muted-foreground/60"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-9 rounded-none px-3 text-xs gap-1 shrink-0"
                                  onClick={() => appendExtraFollowUp(lead)}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add
                                </Button>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                        </Fragment>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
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
