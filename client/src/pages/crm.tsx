import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocation } from "wouter";
import {
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  Flame,
  SunDim,
  Snowflake,
  AlertCircle,
  TrendingUp,
  UserCheck,
  Phone,
  Mail,
  FileText,
  Calendar,
  ExternalLink,
  MessageCircle,
} from "lucide-react";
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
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
import { useToast } from "@/hooks/use-toast";
import type { Lead, Patient } from "@shared/schema";
import { insertLeadSchema } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { extractPaginatedData } from "@/lib/utils";
import { format } from "date-fns";
import { z } from "zod";

const leadFormSchema = insertLeadSchema;
type LeadForm = z.infer<typeof leadFormSchema>;

export default function CRM() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null);
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);
  const [reminderLead, setReminderLead] = useState<Lead | null>(null);
  const [reminderDate, setReminderDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [reminderTime, setReminderTime] = useState("");

  const sendWhatsAppReminder = () => {
    if (!reminderLead) return;

    let dateStr = "";
    try {
      dateStr = format(new Date(reminderDate), "d MMMM yyyy");
    } catch (e) {
      dateStr = reminderDate;
    }

    // Convert 24h time to 12h AM/PM
    let timeStr = reminderTime;
    try {
      const [hours, minutes] = reminderTime.split(':');
      const hour = parseInt(hours, 10);
      const ampm = hour >= 12 ? 'PM' : 'AM';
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
    let phone = (reminderLead.phone || '').replace(/\D/g, '');
    if (phone.length === 10) {
      phone = '91' + phone;
    }
    const whatsappUrl = `https://wa.me/${phone}?text=${encodedMessage}`;
    window.open(whatsappUrl, '_blank');
    setReminderLead(null);
  };

  const getPreviewMessage = () => {
    if (!reminderLead) return "";
    let dateStr = "";
    try {
      dateStr = format(new Date(reminderDate), "d MMMM yyyy");
    } catch (e) {
      dateStr = reminderDate;
    }

    let timeStr = reminderTime;
    if (reminderTime) {
      try {
        const [hours, minutes] = reminderTime.split(':');
        const hour = parseInt(hours, 10);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        timeStr = `${hour12}:${minutes} ${ampm}`;
      } catch (e) {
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

  const form = useForm<LeadForm>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      name: "",
      phone: "",
      status: "warm",
      source: "other",
      notes: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: LeadForm) => {
      const formattedData = {
        ...data,
        notes: data.notes || "",
      };
      return await apiRequest("POST", "/api/leads", formattedData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Lead Created",
        description: "New lead has been successfully added to CRM.",
      });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Create Lead",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: LeadForm) => {
      const formattedData = {
        ...data,
        notes: data.notes || "",
      };
      return await apiRequest("PATCH", `/api/leads/${editingLead?.id}`, formattedData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      toast({
        title: "Lead Updated",
        description: "Lead details have been successfully updated.",
      });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Update Lead",
        description: error.message,
        variant: "destructive",
      });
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
        description: "The lead has been removed.",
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
      return await res.json() as { lead: Lead; patient: Patient };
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

  const onSubmit = (data: LeadForm) => {
    if (editingLead) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const openAddDialog = () => {
    setEditingLead(null);
    form.reset({
      name: "",
      phone: "",
      status: "warm",
      source: "other",
      notes: "",
    });
    setIsDialogOpen(true);
  };

  const openEditDialog = (lead: Lead) => {
    setEditingLead(lead);
    form.reset({
      name: lead.name,
      phone: lead.phone,
      status: lead.status,
      source: lead.source || "other",
      notes: lead.notes || "",
    });
    setIsDialogOpen(true);
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingLead(null);
    form.reset();
  };

  // Metrics calculations
  const totalLeads = leads.length;
  const hotLeads = leads.filter((l) => l.status === "hot").length;
  const warmLeads = leads.filter((l) => l.status === "warm").length;
  const coldLeads = leads.filter((l) => l.status === "cold").length;
  const lostLeads = leads.filter((l) => l.status === "lost").length;
  const convertedLeads = leads.filter((l) => l.status === "converted").length;
  const conversionRate = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

  // Filtered leads list
  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lead.phone && lead.phone.includes(searchQuery));
    const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Badge stylings
  const getStatusBadge = (status: Lead["status"]) => {
    switch (status) {
      case "hot":
        return (
          <Badge className="bg-red-500/10 text-red-500 border border-red-500/20 gap-1 capitalize hover:bg-red-500/20">
            <Flame className="w-3.5 h-3.5 fill-current animate-pulse" />
            Hot
          </Badge>
        );
      case "warm":
        return (
          <Badge className="bg-amber-500/10 text-amber-600 border border-amber-500/20 gap-1 capitalize hover:bg-amber-500/20">
            <SunDim className="w-3.5 h-3.5 fill-current" />
            Warm
          </Badge>
        );
      case "cold":
        return (
          <Badge className="bg-blue-500/10 text-blue-500 border border-blue-500/20 gap-1 capitalize hover:bg-blue-500/20">
            <Snowflake className="w-3.5 h-3.5" />
            Cold
          </Badge>
        );
      case "lost":
        return (
          <Badge className="bg-gray-500/10 text-gray-500 border border-gray-500/20 gap-1 capitalize hover:bg-gray-500/20">
            <AlertCircle className="w-3.5 h-3.5" />
            Lost
          </Badge>
        );
      case "converted":
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 gap-1 capitalize hover:bg-emerald-500/20">
            <UserCheck className="w-3.5 h-3.5" />
            Converted
          </Badge>
        );
    }
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="w-8 h-8 text-primary" />
            CRM Lead Management
          </h1>
          <p className="text-muted-foreground mt-1">
            Capture, track, and convert business leads into registered clinic patients.
          </p>
        </div>
        <Button onClick={openAddDialog} className="gap-2 self-start md:self-auto shadow-md">
          <Plus className="w-5 h-5" />
          Add New Lead
        </Button>
      </div>

      {/* Metrics Section */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Leads */}
        <Card className="shadow-sm border-l-4 border-l-primary relative overflow-hidden bg-gradient-to-br from-card to-card/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Leads</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold">{totalLeads}</div>
            <p className="text-xs text-muted-foreground mt-1">Active pipelines</p>
          </CardContent>
        </Card>

        {/* Hot Leads */}
        <Card className="shadow-sm border-l-4 border-l-red-500 relative overflow-hidden bg-gradient-to-br from-card to-card/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-medium text-red-500 flex items-center gap-1.5">
              <Flame className="w-4 h-4 fill-current text-red-500" />
              Hot Leads
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-red-500">{hotLeads}</div>
            <p className="text-xs text-muted-foreground mt-1">Requires immediate contact</p>
          </CardContent>
        </Card>

        {/* Warm Leads */}
        <Card className="shadow-sm border-l-4 border-l-amber-500 relative overflow-hidden bg-gradient-to-br from-card to-card/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-medium text-amber-600 flex items-center gap-1.5">
              <SunDim className="w-4 h-4 text-amber-500" />
              Warm Leads
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-amber-600">{warmLeads}</div>
            <p className="text-xs text-muted-foreground mt-1">Interested, follow up</p>
          </CardContent>
        </Card>

        {/* Converted Leads */}
        <Card className="shadow-sm border-l-4 border-l-emerald-500 relative overflow-hidden bg-gradient-to-br from-card to-card/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-medium text-emerald-600 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-500" />
              Converted Patients
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-emerald-600">{convertedLeads}</div>
            <p className="text-xs text-muted-foreground mt-1">Added to patient database</p>
          </CardContent>
        </Card>

        {/* Conversion Rate */}
        <Card className="shadow-sm border-l-4 border-l-blue-500 col-span-2 lg:col-span-1 relative overflow-hidden bg-gradient-to-br from-card to-card/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-medium text-blue-600 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-blue-500" />
              Conversion Rate
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-blue-600">{conversionRate}%</div>
            <div className="w-full bg-secondary h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-blue-500 h-full" style={{ width: `${conversionRate}%` }}></div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search controls */}
      <Card className="shadow-sm">
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-muted-foreground" />
            <Input
              placeholder="Search leads by name or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-muted-foreground shrink-0">Filter by Status:</span>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-44">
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

      {/* Main Leads Table */}
      <Card className="shadow-sm overflow-hidden">
        <CardHeader className="border-b bg-card/50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Leads Directory</CardTitle>
              <CardDescription>
                Showing {filteredLeads.length} of {totalLeads} leads
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="p-16 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
              <Users className="w-12 h-12 text-muted-foreground/35" />
              <p className="font-semibold text-lg">No leads found</p>
              <p className="text-sm">Try tweaking your filters or create a new lead to get started.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead>Lead Info</TableHead>
                    <TableHead>Contact Details</TableHead>
                    <TableHead>Lead Status</TableHead>
                    <TableHead>Added Date</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLeads.map((lead) => (
                    <TableRow key={lead.id} className="hover:bg-muted/5">
                      <TableCell className="font-medium align-top py-4">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground text-[15px]">{lead.name}</span>
                          <span className="text-[12px] text-muted-foreground/80 font-normal capitalize">
                            Source: {lead.source}
                          </span>
                          {lead.convertedPatientId && (
                            <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-0.5 mt-0.5">
                              Patient Profile Created
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-4">
                        <div className="flex flex-col gap-1 text-[13px]">
                          {lead.phone ? (
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <Phone className="w-3.5 h-3.5 text-primary/75" />
                              {lead.phone}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60 italic">No phone provided</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-4">
                        {getStatusBadge(lead.status)}
                      </TableCell>
                      <TableCell className="align-top py-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-muted-foreground/70" />
                          {format(new Date(lead.createdAt), "dd MMM yyyy")}
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-4 text-sm max-w-xs text-muted-foreground">
                        <span className="line-clamp-2 block" title={lead.notes || ""}>
                          {lead.notes || "-"}
                        </span>
                      </TableCell>
                      <TableCell className="align-top text-right py-4 space-x-1.5 whitespace-nowrap">
                        {lead.status !== "converted" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white border-emerald-500/20 h-8 gap-1.5"
                            onClick={() => setConvertingLead(lead)}
                          >
                            <UserCheck className="w-4 h-4" />
                            Convert
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-emerald-600 hover:text-emerald-700 h-8 gap-1"
                            onClick={() => setLocation(`/patient/${lead.convertedPatientId}`)}
                          >
                            View Patient
                            <ExternalLink className="w-3 h-3" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50"
                          title="Send WhatsApp Reminder"
                          disabled={!lead.phone}
                          onClick={() => {
                            setReminderLead(lead);
                            setReminderDate(format(new Date(), "yyyy-MM-dd"));
                            setReminderTime("");
                          }}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-primary"
                          onClick={() => openEditDialog(lead)}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setDeletingLead(lead)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Lead Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingLead ? "Edit Lead Details" : "Add New Lead"}</DialogTitle>
            <DialogDescription>
              {editingLead
                ? "Update the CRM details for this lead. Make sure status represents their buying temperature."
                : "Capture lead information to add them to your CRM funnel."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name *</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter lead's full name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone Number (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter 10-digit mobile number" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="source"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lead Source *</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select lead source" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="facebook">Facebook</SelectItem>
                        <SelectItem value="instagram">Instagram</SelectItem>
                        <SelectItem value="friend">Friend</SelectItem>
                        <SelectItem value="referral">Referral</SelectItem>
                        <SelectItem value="google">Google</SelectItem>
                        <SelectItem value="website">Website</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Buying Temperature / Status *</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="hot">🔥 Hot Lead</SelectItem>
                        <SelectItem value="warm">☀️ Warm Lead</SelectItem>
                        <SelectItem value="cold">❄️ Cold Lead</SelectItem>
                        <SelectItem value="lost">❌ Lost Lead</SelectItem>
                        {editingLead && <SelectItem value="converted">✅ Converted Lead</SelectItem>}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notes</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Add details, background, source or follow-up conversations..."
                        rows={3}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="gap-2"
                >
                  {editingLead ? "Save Changes" : "Create Lead"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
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
                You are about to register <strong>{convertingLead?.name}</strong> (Phone: {convertingLead?.phone || "None"})
                as a permanent patient in Clinic Care.
              </p>
              {!convertingLead?.phone ? (
                <div className="bg-destructive/10 p-3 rounded-lg border border-destructive/20 flex gap-3 text-sm text-destructive font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    This lead cannot be converted to a patient because they do not have a phone number.
                    Please edit the lead to add a 10-digit phone number first.
                  </div>
                </div>
              ) : (
                <div className="bg-muted p-3.5 rounded-lg border flex gap-3 text-sm text-foreground">
                  <FileText className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">What will happen?</p>
                    <ul className="list-disc pl-4 mt-1 text-muted-foreground space-y-0.5">
                      <li>A patient record will be created instantly.</li>
                      <li>This lead's status will be marked as "Converted" (represented in green).</li>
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
              Convert & Register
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
              Set the scheduled date and time to generate a WhatsApp reminder for <strong>{reminderLead?.name}</strong>.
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
